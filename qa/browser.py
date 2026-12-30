import contextlib
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from local import WEB


@contextlib.contextmanager
def chromium():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                     args=['--mute-audio', '--disable-background-networking'])
        try:
            print('Chromium', browser.version, flush=True)
            yield browser
        finally:
            browser.close()


def page_for(browser, width=1366, height=768, mobile=False, dark=False):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              locale='vi-VN', timezone_id='Asia/Ho_Chi_Minh',
                              is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1,
                              color_scheme='dark' if dark else 'light', service_workers='block')
    ctx.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).netloc in
              {'localhost:5173', 'localhost:5002', '127.0.0.1:5002'} else r.abort())
    p = ctx.new_page()
    p.set_default_timeout(12000)
    p.errors = []
    p.on('pageerror', lambda err: p.errors.append(str(err)[:180]))
    return p


def login(page, email, password, target='/create-room'):
    page.goto(WEB + '/login?redirect=' + target)
    page.locator('#email').fill(email)
    page.locator('#password').fill(password)
    page.locator('form button[type=submit]').click()
    page.wait_for_url(WEB + target)


def overflow(page):
    return page.evaluate('Math.max(0, document.documentElement.scrollWidth - innerWidth)')
