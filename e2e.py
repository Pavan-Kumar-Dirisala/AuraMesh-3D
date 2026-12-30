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
        sim = page(""); assert sim.get_by_text("Partner").count()
        host = page("host"); host.get_by_text("0 connected").wait_for()
        nodes = [page("node"), page("node")]
        for n in nodes: n.get_by_role("button", name="Start listening").click()
        host.get_by_text("Share computer audio").click()
        for n in nodes: n.get_by_text("Playing in stereo").wait_for(timeout=8000); print("playing")
        host.get_by_text("Cinema 3D").click(); nodes[0].get_by_text("You are front").wait_for(); host.screenshot(path="/tmp/host.png", full_page=True)
        nodes[1].close(); host.get_by_text("1 connected").wait_for()
        print("errors", errs); b.close()
finally:
    srv.terminate()
