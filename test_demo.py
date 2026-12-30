from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,time,os
server=subprocess.Popen(['node','server.js'],env={**os.environ,'PORT':'8181'},stdout=subprocess.DEVNULL)
try:
 time.sleep(.5)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto('http://127.0.0.1:8181');page.get_by_text('BUFF OR NERF?',exact=False).wait_for();page.screenshot(path='/mnt/data/mm-news.png',full_page=True)
  page.locator('[data-action="reports"]').click(); assert page.get_by_text('November 2026 Balance Report').is_visible();page.locator('[data-action="dismiss"]').click()
  page.locator('[data-action="pick:buff"]').click();page.locator('[data-action="candidate:Hercules"]').click();page.locator('[data-action="confirmPick"]').click();page.locator('[data-action="pick:nerf"]').click();page.locator('[data-action="roster:Champions"]').click();page.locator('[data-action="candidate:Loki"]').click();page.locator('[data-action="confirmPick"]').click();page.locator('[data-action="vote"]').click();page.get_by_text('VOTED TODAY').wait_for()
  r=page.request.post('http://127.0.0.1:8181/api/action',data={'action':'vote','buff':'Hercules','nerf':'Loki'});assert r.status==400
  page.locator('[data-action="poll:1"]').click();page.locator('[data-action="submitPoll"]').click();page.get_by_text('Vote recorded',exact=False).wait_for()
  page.locator('[data-action="tab:Creators"]').click();page.screenshot(path='/mnt/data/mm-creators.png',full_page=True);page.locator('[data-action="languages"]').click();page.locator('[data-action="lang:Tamil"]').click();assert page.get_by_text('Road to the Top League').is_visible();assert not page.get_by_text('Best Beginner Decks').count();page.locator('[data-action="category:Guides"]').click();assert page.get_by_text('No matching videos').is_visible();page.locator('[data-action="resetFilters"]').click();page.locator('[data-action="more"]').click();assert page.get_by_text('Master Your Champions').is_visible()
  page.locator('[data-action="tab:Events"]').click();page.screenshot(path='/mnt/data/mm-events.png',full_page=True);page.locator('[data-action="claim:dust"]').click();page.get_by_text('REWARD CLAIMED').wait_for();page.locator('[data-action="dismiss"]').first.click();r=page.request.post('http://127.0.0.1:8181/api/action',data={'action':'claim','id':'dust'});assert r.status==400
  page.reload();page.get_by_text('VOTED TODAY').wait_for();page.locator('[data-action="tab:Events"]').click();assert not page.locator('[data-action="claim:dust"]').count()
  page.locator('[data-action="tab:News"]').click();page.locator('[data-action="redeem"]').click();page.locator('#code').fill('MYTHDEMO');page.locator('[data-action="redeemSubmit"]').click();page.get_by_text('CODE REDEEMED').wait_for();page.locator('[data-action="dismiss"]').first.click();page.locator('[data-action="feedback"]').click();page.locator('#feedbackText').fill('Example test feedback');page.locator('[data-action="feedbackSubmit"]').click();page.get_by_text('REPORT RECEIVED').wait_for();page.goto('http://127.0.0.1:8181/admin');page.locator('#load').click();page.wait_for_function("document.querySelector('#feedback').textContent.includes('Example test feedback')");assert not errors,errors
  page.goto(Path('/mnt/data/Mini_Myths_Community_Demo.html').as_uri());page.get_by_text('BUFF OR NERF?',exact=False).wait_for();assert not errors,errors
  print('PASS: browser loading, archive, daily vote, duplicate rejection, poll, language + category, empty reset, load more, reward claim, duplicate rejection, persistence, redeem, report, admin read, standalone load; no JS page errors')
  browser.close()
finally:
 server.terminate();server.wait();Path('demo-state.json').unlink(missing_ok=True)
