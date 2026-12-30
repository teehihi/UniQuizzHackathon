"""Two isolated real UI clients against Express, Socket.IO and a disposable MongoDB."""
import re
import sys
import traceback
from browser import chromium, page_for, login, overflow, expect
from local import WEB, local_stack, account, deck, request


def exercise(browser, case):
    email, password, token = account()
    quiz = deck(token)
    host = page_for(browser)
    guest = page_for(browser, 390, 844, True)
    links = []
    def intercept(ws):
        upstream = ws.connect_to_server()
        links.append((ws, upstream))
    if case == 'reconnect':
        guest.route_web_socket('**/socket.io/**', intercept)
    try:
        login(host, email, password)
        host.locator('select').first.select_option(quiz['_id'])
        manual = case == 'manual'
        if manual:
            host.locator('input[value=manual]').check()
        if case == 'interval':
            host.locator('input[type=number]').nth(1).fill('1')
        if case == 'timeout':
            host.locator('input[type=number]').first.fill('10')
        if case in ('resume', 'reconnect'):
            host.locator('input[type=checkbox]').last.uncheck()
        host.get_by_role('button', name='Tạo phòng', exact=True).click()
        host.wait_for_url(re.compile(r'/room/[A-Z0-9]{6}$'))
        code = host.url.split('/')[-1]
        invite = '/r/' + code if manual else '/join-room?code=' + code
        guest.goto(WEB + invite)
        expect(guest.get_by_placeholder('VD:', exact=False)).to_have_value(code)
        guest.get_by_placeholder('Nhập tên hiển thị').fill('Khách QA')
        guest.get_by_role('button', name='THAM GIA NGAY').tap()
        guest.wait_for_url(WEB + '/room/' + code)
        start = host.get_by_role('button', name='BẮT ĐẦU', exact=True)
        expect(start).to_be_enabled(timeout=10000)
        host.get_by_text('Khách QA', exact=True).first.wait_for()
        print(case, 'lobby OK', 'mobile overflow', overflow(guest))
        start.click()
        first = guest.get_by_role('button', name=re.compile(r'Đúng 1$'))
        first.wait_for()
        if case != 'timeout':
            first.tap()
            expect(host.get_by_text('100%', exact=True).first).to_be_visible()
            print(case, 'host progress 100%, Q1 overflow', overflow(guest))
        else:
            expect(first).to_be_disabled(timeout=12000)
            print(case, 'first question timed out')
        if case == 'reconnect':
            assert len(links) == 1
            guest.context.set_offline(True)
            for end in links[0]:
                end.close(code=1001, reason='QA temporary loss')
            host.get_by_text('2/2', exact=True).first.wait_for(timeout=8000)
            guest.context.set_offline(False)
        if case == 'host':
            host.reload()
            host.get_by_text('Khách QA', exact=True).first.wait_for()

        if manual:
            host.get_by_role('button', name=re.compile('Câu tiếp theo')).click(timeout=4000)
        if case == 'resume':
            guest.reload()
            expect(first).to_be_disabled(timeout=2500)
        choice = 'Đúng 2$' if case == 'timeout' else 'Sai 2$'
        second = guest.get_by_role('button', name=re.compile(choice))
        second.wait_for(timeout=11000)
        if case == 'reconnect':
            assert len(links) >= 2
            print('Genuine Socket.IO reconnects', len(links)-1)
        expect(host.get_by_text('2/2', exact=True).first).to_be_visible()
        second.tap()
        expect(host.get_by_text('100%', exact=True).first).to_be_visible()
        if manual:
            host.get_by_role('button', name=re.compile('Câu tiếp theo')).click()
        points = host.get_by_text(re.compile(r'^\d+ pts$')).first
        points.wait_for(timeout=9000)
        score = int(points.inner_text().split()[0])
        assert 1000 <= score <= 1500, score
        expect(guest.get_by_text(str(score), exact=True).first).to_be_visible()
        print(case, 'host / guest score', score, 'final overflow', overflow(guest))
        assert not host.errors and not guest.errors, (host.errors, guest.errors)
        top = request('/rooms/' + code + '/leaderboard')['rankings'][0]
        assert top['score'] == score and top['correctAnswers'] == 1
        assert top['totalAnswers'] == (1 if case == 'timeout' else 2)
        if case == 'host':
            host.get_by_role('button', name='Bắt đầu lượt mới').click()
            expect(start).to_be_enabled()
            host.get_by_text('Khách QA', exact=True).first.wait_for()
            start.click()
            first.wait_for()
            expect(first).to_be_enabled()
            expect(host.get_by_text('0%', exact=True).first).to_be_visible()
    except Exception:
        for who, p in [('host', host), ('guest', guest)]:
            print(case, who, p.url.split('/')[-2], p.errors)
        raise
    finally:
        guest.context.close()
        host.context.close()


if __name__ == '__main__':
    failures = []
    with local_stack(), chromium() as browser:
        for case in sys.argv[1:] or ['auto', 'manual', 'resume', 'interval', 'reconnect', 'host', 'timeout']:
            try:
                exercise(browser, case)
                print('PASS', case)
            except Exception:
                failures.append(case)
                traceback.print_exc(limit=3)
    if failures:
        sys.exit('Failed ' + ', '.join(failures))
