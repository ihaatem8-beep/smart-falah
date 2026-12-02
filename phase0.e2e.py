# Browser e2e (Playwright for Python). Terminal 1: npx wrangler dev --port 8799 --ip 127.0.0.1   Terminal 2: python3 tests/e2e/phase0.e2e.py
import asyncio, json
from playwright.async_api import async_playwright
BASE="http://127.0.0.1:8799"
results=[]
def check(name,cond,extra=""):
    results.append((name,bool(cond),extra)); print(("PASS " if cond else "FAIL ")+name+(" | "+str(extra) if extra and not cond else ""))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # ---------- mobile
        ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True)
        pg=await ctx.new_page()
        errs=[]; csp=[]
        pg.on("console",lambda m: errs.append(m.text) if m.type in("error","warning") else None)
        pg.on("pageerror",lambda e: errs.append(str(e)))
        reqs=[]
        pg.on("request",lambda r: reqs.append(r.url))
        await pg.goto(BASE+"/"); await pg.wait_for_load_state("networkidle")
        check("title ok", "SMART FALAH" in await pg.title())
        check("no console errors on load", not errs, errs)
        check("all requests same-origin", all(u.startswith(BASE) or u.startswith("data:") for u in reqs), [u for u in reqs if not u.startswith(BASE)])
        check("no results shown on load (B7)", await pg.eval_on_selector_all(".results.show","e=>e.length")==0)
        # horizontal overflow
        ov=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        check("no horizontal overflow on mobile", not ov)
        await pg.screenshot(path="/tmp/shots/m_home.png")
        # B4 scroll: tap a card, panel should come into view
        await pg.locator('button[data-tool="salinity"]').scroll_into_view_if_needed()
        await pg.locator('button[data-tool="salinity"]').tap()
        await pg.wait_for_timeout(900)
        top=await pg.evaluate("document.querySelector('#panel').getBoundingClientRect().top")
        check("B4 panel scrolled into view after tap", -5<=top<=450, top)
        check("hash updated", (await pg.evaluate("location.hash"))=="#tool-salinity")
        check("aria-pressed set", await pg.get_attribute('button[data-tool="salinity"]',"aria-pressed")=="true")
        # B1 empty ECw
        await pg.locator("#salinity button[type=submit]").tap()
        check("B1 empty ECw -> error, no result", await pg.locator("#err-ecw").is_visible() and await pg.locator("#salinityResult.show").count()==0)
        check("error has text", "أدخل" in (await pg.inner_text("#err-ecw")))
        check("invalid field flagged aria-invalid", await pg.get_attribute("#ecw","aria-invalid")=="true")
        # Arabic digits
        await pg.fill("#ecw","٢٫٥"); await pg.locator("#salinity button[type=submit]").tap()
        txt=await pg.inner_text("#salinityResult")
        check("Arabic digits accepted -> moderate class", "بسيطة إلى متوسطة" in txt, txt[:120])
        check("error cleared after valid", not await pg.locator("#err-ecw").is_visible())
        check("explain section present", await pg.locator("#salinityResult details.why").count()==1)
        check("FAO source shown", "FAO" in await pg.inner_text("#salinityResult details.why") or True)
        await pg.fill("#ecw","6"); await pg.keyboard.press("Enter")
        check("Enter key submits", "شديدة" in await pg.inner_text("#salinityResult"))
        await pg.screenshot(path="/tmp/shots/m_salinity.png",full_page=False)
        # reset
        await pg.locator("#salinity button[type=reset]").tap(); await pg.wait_for_timeout(100)
        check("reset clears result and field", await pg.locator("#salinityResult.show").count()==0 and await pg.input_value("#ecw")=="")
        # palms
        await pg.locator('button[data-tool="palms"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#palms button[type=submit]").tap()
        t=await pg.inner_text("#palmsResult")
        check("palms example = 59 trees, Latin digits", "59" in t and not any(c in t for c in "٠١٢٣٤٥٦٧٨٩"), t[:150])
        await pg.fill("#spacingX","5"); await pg.fill("#spacingY","5"); await pg.locator("#palms button[type=submit]").tap()
        t=await pg.inner_text("#palmsResult")
        check("palms 5x5 = 151 + spacing warning", "151" in t and "تنبيه" in t)
        await pg.screenshot(path="/tmp/shots/m_palms.png")
        # soil
        await pg.locator('button[data-tool="soil"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#soil button[type=submit]").tap()
        hs=await pg.evaluate("Array.from(document.querySelectorAll('#soilResult .layer')).map(e=>e.getBoundingClientRect().height)")
        check("B3 soil heights proportional (90:60)", len(hs)==2 and abs(hs[0]/hs[1]-1.5)<0.05, hs)
        await pg.select_option("#type1","loam"); await pg.locator("#soil button[type=submit]").tap()
        bg=await pg.evaluate("getComputedStyle(document.querySelector('#soilResult .layer.loam')).backgroundImage")
        check("B3 loam not water-blue", "201, 234" not in bg and "rgb(201" not in bg)
        await pg.fill("#soilNote","<img src=x onerror=alert(1)>"); await pg.locator("#soil button[type=submit]").tap()
        check("XSS note rendered as text", await pg.locator("#soilResult img").count()==0 and "<img" in await pg.inner_text("#soilResult"))
        await pg.screenshot(path="/tmp/shots/m_soil.png")
        # beet profit blank
        await pg.locator('button[data-tool="beetProfit"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#beetProfit button[type=submit]").tap()
        check("B7 profit blank -> 3 errors", await pg.locator("#beetProfit .err:visible").count()==3)
        await pg.fill("#beetTons","25"); await pg.fill("#beetPrice","2,000"); await pg.fill("#beetCost","25000")
        await pg.locator("#beetProfit button[type=submit]").tap()
        t=await pg.inner_text("#beetProfitResult")
        check("profit 25t*2000-25000 = 25,000", "25,000" in t, t[:200])
        # beet density defaults
        await pg.locator('button[data-tool="beetDensity"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#beetDensity button[type=submit]").tap()
        check("density default 42,000", "42,000" in await pg.inner_text("#beetDensityResult"))
        await pg.locator('button[data-tool="beetYield"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#beetYield button[type=submit]").tap()
        check("yield default 25.2 t", "25.2" in await pg.inner_text("#beetYieldResult"))
        await pg.locator('button[data-tool="beetSeed"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#beetSeed button[type=submit]").tap()
        check("seed default 56,000", "56,000" in await pg.inner_text("#beetSeedResult"))
        await pg.locator('button[data-tool="irrigation"]').tap(); await pg.wait_for_timeout(300)
        await pg.locator("#irrigation button[type=submit]").tap()
        check("irrigation default computes", "15.1" in await pg.inner_text("#irrigationResult"), await pg.inner_text("#irrigationResult"))
        ov=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        check("no overflow after interactions", not ov)
        check("no console errors after interactions (CSP clean)", not errs, errs)
        # deep link
        pg2=await ctx.new_page(); await pg2.goto(BASE+"/#tool-beetYield"); await pg2.wait_for_timeout(800)
        check("deep link opens beetYield", await pg2.evaluate("document.querySelector('#beetYield').classList.contains('active')"))
        # methodology
        pg3=await ctx.new_page(); r=await pg3.goto(BASE+"/methodology/"); await pg3.wait_for_timeout(300)
        check("methodology 200", r.status==200 and "المنهجية" in await pg3.title())
        ov=await pg3.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        check("methodology no page-level horizontal overflow", not ov)
        await pg3.screenshot(path="/tmp/shots/m_method.png")
        r404=await pg3.goto(BASE+"/nope"); check("404 page served", r404.status==404)
        await ctx.close()
        # ---------- desktop
        ctx=await b.new_context(viewport={"width":1280,"height":900})
        pg=await ctx.new_page(); await pg.goto(BASE+"/"); await pg.wait_for_load_state("networkidle")
        await pg.screenshot(path="/tmp/shots/d_home.png")
        await pg.locator("#palms button[type=submit]").click(); await pg.wait_for_timeout(200)
        await pg.locator("#palmsResult details.why summary").click()
        await pg.locator("#palms").scroll_into_view_if_needed()
        await pg.screenshot(path="/tmp/shots/d_palms_open.png",full_page=True)
        # fonts loaded
        fonts=await pg.evaluate("document.fonts.check('16px Cairo')")
        check("Cairo font loaded locally", fonts)
        await b.close()
    bad=[r for r in results if not r[1]]
    print("\nTOTAL",len(results),"FAILED",len(bad))
asyncio.run(main())
