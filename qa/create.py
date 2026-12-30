"""Five editor sources, mentor and error recovery on a real local SPA and API."""
import base64
import json
import re
import subprocess
import sys
from browser import chromium, expect, page_for, login, overflow
from local import ROOT, WEB, request, account, local_stack

example = json.loads(subprocess.check_output(['node', 'qa/sources.cjs'], cwd=ROOT))
labels = {'url': 'Web URL', 'youtube': 'YouTube', 'text': 'Văn bản', 'manual': 'Tự soạn'}


def upload(page, ext):
    page.locator('input[type=file]').first.set_input_files(
        {'name': 'sinh-hoc.' + ext, 'mimeType': example['types'][ext],
         'buffer': base64.b64decode(example['files'][ext])})


def configure(page, case):
    page.goto(WEB + '/create')
    tab = 'text' if case in ('retry', 'caps', 'timeout') else case
    source = page.locator('.create-source-tab').filter(has_text=labels.get(tab, 'Tải file'))
    source.click()
    if tab == 'text':
        page.locator('#create-text').fill(
            {'timeout': 'UQSLOW ', 'retry': 'UQBUSY '}.get(case, '') + example['text'])
    elif tab in ('url', 'youtube'):
        page.locator('#create-' + tab).fill(example['video' if tab == 'youtube' else 'article'])
    elif tab != 'manual':
        upload(page, tab)
    page.locator('#title').fill('Sinh học ' + case)
    quantity = page.get_by_label('Nhập số lượng câu hỏi')
    quantity.fill('1')
    quantity.blur()
    assert overflow(page) == 0, 'Overflow in source panel'
    if case == 'caps':
        expect(page.locator('#questionCount')).to_have_attribute('max', '20', timeout=1200)
        page.locator('.create-source-tab').filter(has_text='Tự soạn').click()
        quantity.fill('40')
        quantity.blur()
        expect(quantity).to_have_value('40')
        source.click()
        expect(quantity).to_have_value('20')
        return
    page.locator('button.create-primary').click()
    if case in ('retry', 'timeout'):
        alert = page.locator('.create-error')
        expect(alert).to_contain_text(re.compile('quá tải|bận|quá thời gian|hết thời gian|chờ quá lâu', re.I), timeout=6500)
        expect(page.locator('#title')).to_have_value('Sinh học ' + case)
        expect(page.locator('#create-text')).to_have_value(re.compile('UQ'))
        page.locator('#create-text').fill(example['text'])
        page.locator('button.create-primary').click()


def create(page, case, token):
    configure(page, case)
    if case == 'caps':
        return
    q = example['question']
    editor = page.get_by_placeholder('Nhập nội dung câu hỏi...')
    if case in ('retry', 'timeout'):
        editor.wait_for()
    else:
        page.locator('textarea[placeholder*="nội dung câu hỏi"], .create-error').first.wait_for()
        if page.locator('.create-error').count():
            raise AssertionError('Rejected valid source for ' + case)
    if case == 'manual':
        editor.fill(q['question'])
        for i, option in enumerate(q['options']):
            page.get_by_placeholder('Nội dung phương án ' + 'ABCD'[i] + '...').fill(option)
        page.get_by_title('Bấm để chọn làm đáp án đúng').filter(has_text='B').click()
    expect(editor).to_have_value(q['question'])
    expect(page.get_by_title('Đang là đáp án đúng')).to_have_count(1)
    assert overflow(page) == 0, 'Overflow in question editor'
    with page.expect_response(lambda r: r.url.endswith('/api/decks') and r.request.method == 'POST') as saved:
        page.get_by_role('button', name=re.compile('Lưu.*Quiz', re.I)).click()
    assert saved.value.status == 201
    page.get_by_text(re.compile('Tạo Quiz thành công')).first.wait_for()
    entry = request('/decks/' + saved.value.json()['_id'], token=token)
    assert entry['questions'][0]['answer'] == q['answer']
    assert len(entry['questions']) == 1 and not entry['isPublic']
    assert overflow(page) == 0, 'Overflow in completion panel'


def mentor(page):
    page.goto(WEB + '/mentor')
    upload(page, 'pptx')
    page.get_by_role('heading', name='Thực vật học').first.wait_for()
    chat = page.locator('.mentor-chat')
    chat.locator('input').fill('Diệp lục có vai trò gì?')
    with page.expect_response('**/api/mentor/chat') as reply:
        chat.get_by_role('button', name='Gửi').click()
    assert reply.value.status == 200
    expect(chat.locator('input')).to_be_enabled()
    assert '[object Object]' not in chat.inner_text(), 'Mentor printed [object Object]'
    expect(chat).to_contain_text('Diệp lục giúp cây thu nhận ánh sáng.')
    assert overflow(page) == 0, 'Overflow in mentor chat'


def run(browser):
    email, password, token = account()
    failures = []
    cases = sys.argv[1:] or ['pdf', 'docx', 'pptx', 'url', 'youtube', 'text', 'manual',
                             'caps', 'retry', 'timeout', 'mentor']
    for mobile in (False, True):
        p = page_for(browser, 360, 800, True, True) if mobile else page_for(browser)
        login(p, email, password, '/create')
        for case in cases:
            p.errors.clear()
            try:
                if case == 'mentor':
                    mentor(p)
                else:
                    create(p, case, token)
                assert not p.errors, p.errors
                print('PASS', p.viewport_size['width'], case, 'overflow', overflow(p))
            except Exception as err:
                failures.append((mobile, case))
                print('FAIL', p.viewport_size['width'], case, type(err).__name__,
                      str(err).strip().splitlines()[0][:130] if str(err).strip() else '', p.errors[:2])
        p.context.close()
    if failures:
        sys.exit('Failed ' + str(failures))


if __name__ == '__main__':
    with local_stack(), chromium() as browser:
        run(browser)
