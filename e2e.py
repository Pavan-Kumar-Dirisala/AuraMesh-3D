import subprocess, sys, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", "8766", "--log-level", "error"], cwd="apps/api")
try:
    time.sleep(2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        errs = []
        def page(q):
            g = b.new_page(); g.on("pageerror", lambda e: errs.append(str(e)))
            g.add_init_script("""navigator.mediaDevices && (navigator.mediaDevices.getDisplayMedia = async () => {
              const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream; })""")
            g.goto("http://localhost:8766/?room=e2e&view=" + q); return g
        sim = page("sim"); sim.get_by_text("5 speakers").click(); assert sim.get_by_text("Center: low").count()
        host = page("host"); host.get_by_text("Connected").wait_for()
        nodes = [page("node"), page("node")]
        for n in nodes: n.get_by_role("button", name="Join room").click()
        host.get_by_text("Auto-assign").click(); host.get_by_text("Share tab audio").click()
        for n in nodes: n.get_by_text("clock round trip").wait_for(timeout=8000); print(n.locator("p").first.inner_text())
        time.sleep(1); print("meters", host.eval_on_selector_all("meter", "m => m.map(x => +x.value.toFixed(2))"))
        nodes[1].close(); time.sleep(1); assert host.locator("input[type=range]").count() == 1
        print("errors", errs); b.close()
finally:
    srv.terminate()
