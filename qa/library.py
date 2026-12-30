"""RAG library via the real mobile and desktop routes. External AI is a fixture."""
import re
import sys
from browser import chromium, expect, login, page_for, overflow
from local import account, request, local_stack, WEB
from create import example


def run(browser, mobile):
    email, password, token = account()
    for i in range(13):
        out = request('/upload', {'title': 'Quang hợp ' + str(i), 'questionCount': 1,
                                 'preview': True, 'text': example['text'], 'storeDocument': True}, token)
        assert out['storedDocument']
    failed = []
    p = page_for(browser, 360, 800, True, True) if mobile else page_for(browser)
    p.on('dialog', lambda dialog: dialog.accept())
    login(p, email, password, '/rag-documents')
    cards = p.locator('.rag-library-main h3').filter(has_text='Quang hợp')
    search = p.get_by_placeholder(re.compile('Tìm kiếm tài liệu'))
    for case in ['pages', 'filter', 'search', 'history', 'delete']:
        try:
            p.goto(WEB + '/rag-documents')
            expect(cards).to_have_count(12)
            if case == 'pages':
                p.get_by_role('button', name='2', exact=True).click(timeout=2500)
                expect(cards).to_have_count(1)
            if case == 'filter':
                p.get_by_role('button', name='Bộ lọc nâng cao').click()
                p.locator('.rag-library-main select').first.select_option('pdf')
                p.get_by_text('Chưa có tài liệu nào', exact=True).wait_for(timeout=2500)
                expect(cards).to_have_count(0)
                p.locator('.rag-library-main select').first.select_option('txt')
                expect(cards).to_have_count(12)
            if case == 'search':
                search.fill('Quang')
                search.press('Enter')
                expect(p.locator('main')).to_contain_text('Tìm thấy 13 kết quả')
                expect(p.locator('main')).to_contain_text('Đoạn văn liên quan')
                expect(cards).to_have_count(12)
                assert len(set(cards.all_inner_texts())) == 12
                history = request('/rag/search/history', token=token)['history']
                assert sum(1 for h in history if h['query'] == 'Quang') == 1
                assert next(h['resultCount'] for h in history if h['query'] == 'Quang') == 13
            if case == 'history':
                search.focus()
                p.get_by_role('button', name=re.compile('Quang.*Lịch sử')).first.click(timeout=3000)
                expect(search).to_have_value('Quang')
            if case == 'delete':
                p.get_by_role('button', name='2', exact=True).click(timeout=2500)
                expect(cards).to_have_count(1)
                p.locator('main button[title="Xóa"]').first.click()
                expect(cards).to_have_count(12)
                assert request('/rag/documents', token=token)['pagination']['totalItems'] == 12
            assert overflow(p) == 0 and not p.errors, p.errors
            print('PASS', p.viewport_size['width'], case)
        except Exception as exc:
            print('FAIL', p.viewport_size['width'], case, type(exc).__name__, str(exc).splitlines()[0][:100])
            failed.append(case)
    p.context.close()
    return failed


if __name__ == '__main__':
    with local_stack(), chromium() as browser:
        failures = run(browser, False) + run(browser, True)
        if failures:
            sys.exit('Failed ' + str(failures))
