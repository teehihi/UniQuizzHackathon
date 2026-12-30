"""Practice, dashboard, public links and search through the built SPA."""
import re
import secrets
import sys
from browser import chromium, expect, page_for, login, overflow
from local import WEB, request, deck, account, local_stack


def solo(page, quiz, signed_in):
    page.goto(WEB + ('/quiz/' if signed_in else '/decks/public/') + quiz['_id'])
    for option, action in [('Đúng 1', 'Tiếp theo'), ('Sai 2', 'Xem kết quả')]:
        page.locator('.solo-option').filter(has_text=option).click()
        page.get_by_role('button', name='Kiểm tra').click()
        page.get_by_role('button', name=action).click()
    page.get_by_text('50%', exact=True).first.wait_for()
    page.get_by_text('Đã cập nhật kết quả' if signed_in else 'Bạn chưa đăng nhập.').first.wait_for()
    assert overflow(page) == 0
    if signed_in:
        page.goto(WEB + '/dashboard')
        expect(page.locator('.dash-value')).to_have_text(['1', '50%', '1 ngày', '1'])
        assert overflow(page) == 0


def search(page, quiz):
    page.goto(WEB + '/search')
    page.locator('#search-query').fill('DEMO')
    page.locator('#search-type').select_option('quiz')
    page.locator('.search-submit').click()
    result = page.locator('.search-result-card').first
    expect(result).to_have_attribute('href', '/quiz/' + quiz['_id'])
    expect(result).to_contain_text('2 câu hỏi')
    page.locator('#search-query').fill('ChắcChắnKhôngCó')
    page.locator('.search-submit').click()
    page.get_by_text('Không tìm thấy kết quả', exact=True).wait_for()
    page.go_back()
    expect(page.locator('#search-query')).to_have_value('DEMO')
    result.click()
    page.locator('.solo-option').first.wait_for()


def share(page, cards):
    page.context.grant_permissions(['clipboard-read', 'clipboard-write'], origin=WEB)
    page.goto(WEB + '/my-flashcards')
    page.get_by_role('button', name='Chia sẻ', exact=True).first.click()
    copy_button = page.get_by_text('Copy link', exact=True)
    box = copy_button.bounding_box()
    print('Share menu copy target:', round(box['y']), 'in', page.viewport_size['height'])
    preview = page.get_by_text(re.compile(r'^https?://.+/flashcard/')).first
    if preview.count():
        print('Share preview on expected origin:', preview.inner_text().startswith(WEB + '/'))
    copy_button.click(timeout=3500)
    page.get_by_text('Đã copy!', exact=True).wait_for()
    copied = page.evaluate('navigator.clipboard.readText()')
    assert copied == WEB + '/flashcard/' + cards['_id'], 'Copied URL does not match SPA origin'


def flash(page, cards):
    page.goto(WEB + '/flashcard/' + cards['_id'])
    page.get_by_text('Chú mèo', exact=True).first.wait_for(timeout=5000)
    page.locator('.flashcard-front').click()
    page.wait_for_function('''() => {
      const element = document.querySelector(".flashcard-back").parentElement;
      return new DOMMatrix(getComputedStyle(element).transform).m11 < -0.90;
    }''')
    expect(page.locator('.flashcard-back')).to_contain_text('Cat')
    assert overflow(page) == 0


def run(browser):
    email, password, token = account()
    quiz = deck(token, public=True)
    cards = request('/flashcards', {'title': 'QA học từ', 'courseCode': 'QA',
                                    'flashcards': [{'front': 'Chú mèo', 'back': 'Cat'}]}, token, status=201)
    request('/flashcards/' + cards['_id'] + '/public', {'isPublic': True}, token, method='PATCH')
    failed = []
    for case in sys.argv[1:] or ('practice', 'guest', 'flash', 'owner-flash', 'search', 'share', 'expired', 'profile'):
        signed_in = case in ('practice', 'owner-flash', 'share', 'profile')
        p = page_for(browser) if signed_in else page_for(browser, 360, 800, True, True)
        try:
            if signed_in:
                login(p, email, password, '/dashboard')
            if case == 'profile':
                p.get_by_role('button', name=re.compile('Host QA')).first.click()
                p.locator('input[type=text]').last.fill('Tên vừa sửa')
                p.get_by_role('button', name='Lưu thay đổi').click()
                p.get_by_role('button', name=re.compile('Tên vừa sửa')).first.wait_for(timeout=4000)
                expect(p.locator('#dash-title')).to_contain_text('Tên vừa sửa')
                p.get_by_role('button', name=re.compile('Tên vừa sửa')).first.click()
                p.get_by_role('button', name='Đổi mật khẩu', exact=True).first.click()
                pwd = secrets.token_urlsafe(18)
                for i, value in enumerate([password, pwd, pwd]):
                    p.locator('input[type=password]').nth(i).fill(value)
                p.get_by_role('button', name='Đổi mật khẩu', exact=True).last.click()
                p.get_by_text('Đổi mật khẩu thành công', exact=True).wait_for()
                p.reload()
                expect(p.locator('.dash-value')).to_have_count(4)
            if case == 'expired':
                p.goto(WEB)
                p.evaluate("localStorage.setItem('token', 'malformed'); localStorage.setItem('user', JSON.stringify({fullName:'Khách QA'}))")
                solo(p, quiz, False)
            if case in ('practice', 'guest'):
                solo(p, quiz, signed_in)
            if case in ('flash', 'owner-flash'):
                flash(p, cards)
            if case == 'search':
                search(p, quiz)
            if case == 'share':
                share(p, cards)
            assert not p.errors, p.errors
            print('PASS', case, 'overflow', overflow(p))
        except Exception as err:
            failed.append(case)
            print('FAIL', case, type(err).__name__, str(err).strip().splitlines()[0][:160],
                  p.url.split('?')[0].split('/')[3], p.errors)
        finally:
            p.context.close()
    if failed:
        sys.exit('Failed ' + ', '.join(failed))


if __name__ == '__main__':
    with local_stack(), chromium() as browser:
        run(browser)
