const { chromium } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = process.env.SHOTS || 'test-results/messaging-v4';
const origin = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3100';
const widths = new Set((process.env.VISUAL_WIDTHS ?? "").split(",").filter(Boolean).map(Number));
const before = process.argv.includes('--before');
const now = Date.now();
const date = (minutes) => new Date(now - minutes * 60000).toISOString();
const user = { id: 'qa-me', name: 'Avery Morgan', email: 'avery@example.invalid', campusId: 'main', role: 'member', family: [] };
const names = ['Maya Bennett', 'Jordan Ellis', 'Leah Thompson', 'Noah Wilson', 'Grace Okafor', 'Samuel Chen', 'Amara Davis', 'Oliver Reid'];
const threads = names.map((otherName, i) => ({
  id: 'dm' + i, otherName, otherUserId: 'qa-' + i,
  lastMessage: ['I’ll bring the extra copies on Saturday.', 'Thanks for checking in!', 'That sounds good to me.', 'See you after service.', 'Would you be free next week?', 'I shared the notes from our meeting.', 'Thanks, Avery.', 'Have a great rest of your week!'][i],
  lastMessageAt: date(10 + i * 95)
}));
const group = { id: 'qa-group', name: 'Sunday Welcome Team', category: 'ministry', members: [user, {id:'qa-0',name:names[0]}, {id:'qa-1',name:names[1]}] };
const groupChats = [{ groupId: group.id, name: group.name, category: group.category, lastMessageAt: date(15), lastMessage: 'Jordan: I can take the first shift.', unreadCount: 2 }];
const groupIcon = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" fill="#d9e7d8"/><path d="M19 44V30l13-11 13 11v14H19zM28 44V34h8v10" fill="none" stroke="#365e48" stroke-linejoin="round" stroke-width="2.5"/></svg>';
const attachmentUrl = '/api/chat/attachment?id=qa-image';
const photo = '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="176"><rect width="360" height="176" fill="#e8ebdf"/><rect x="34" y="34" width="292" height="108" rx="5" fill="#f9f8f2"/><text x="56" y="83" font-size="20" fill="#28352f">Welcome team schedule</text><text x="56" y="113" font-size="14" fill="#43564b">Saturday · 9:30 AM</text></svg>';
const message = (i, content, mine, extra = {}) => ({
  id: 'qa-message-' + i, content, senderId: mine ? user.id : (extra.senderId ?? 'qa-0'),
  senderName: mine ? user.name : (extra.senderName ?? names[0]), createdAt: date(53 - i * 5), ...extra,
});
const direct = [
  message(0, 'Hi Avery! Are you still able to help at the welcome table this weekend?', false, { createdAt: date(1600) }),
  message(1, 'Yes, I’ll be there. Could you send me the rundown?', true, {readAt: date(40)}),
  message(2, 'Here’s the plan for Saturday.\n\n• 9:30 — Set up the welcome table\n• 10:00 — Meet the volunteers\n• 10:15 — Open the doors', false),
  message(3, 'I can prep the sign-in sheet before we start.', true, {
    reply: {messageId:'qa-message-2',senderName:names[0],excerpt:'Here’s the plan for Saturday.', kind:'text'}, readAt:date(25),
  }),
  message(4, '', false, {attachmentUrl, attachmentType:'image', attachmentName:'welcome-schedule.png'}),
  message(5, '', false, {attachmentUrl:'/api/chat/attachment?id=qa-voice', attachmentType:'audio/wav', attachmentName:'voice-message.wav'}),
  message(6, 'I’ll bring the extra copies on Saturday.', false),
];
function tinyWav() {
  const wav = Buffer.alloc(44);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(0, 40);
  return wav;
}
const groupMessages = [
  message(0, 'Thanks for volunteering this Sunday! We’ll meet in the lobby at 9:30.', false),
  message(1, 'I’ll bring the printed welcome cards.', true, {seenCount:2}),
  message(2, 'I can take the first shift.', false, {senderId:'qa-1',senderName:names[1]}),
];
async function fixture(page, dark) {
  await page.addInitScript((theme) => localStorage.setItem('shanah-app-theme', theme), dark ? 'dark' : 'light');
  const unread = {dm0: 2, dm3: 1, group: 2};
  const messagesByThread = new Map();
  let counter = 20;
  let attachmentAttempts = 0;
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (json, status = 200) => route.fulfill({json, status});
    switch (url.pathname) {
      case '/api/auth': return json({user});
      case '/api/messages/block': return json({blocks:[], reports:[]});
      case '/api/messages': {
        const threadId = url.searchParams.get('threadId');
        if (route.request().method() === 'POST') {
          const input = route.request().postDataJSON();
          if (input.action) return json({});
          if (input.content === 'Reject sample') return json({error:'Could not send sample.'}, 400);
          const stored = messagesByThread.get(input.threadId) ?? [...direct];
          const sent = message(++counter, input.content, true, {createdAt: new Date().toISOString()});
          stored.push(sent);
          messagesByThread.set(input.threadId, stored);
          return json({thread: threads.find(t => t.id === input.threadId), message: sent}, 201);
        }
        if (threadId) {
          unread[threadId] = 0;
          return json({thread:threads.find(t=>t.id===threadId), messages:messagesByThread.get(threadId) ?? direct, typingUsers:[]});
        }
        return json({threads,groupChats,members:[]});
      }
      case '/api/groups': return json({group});
      case '/api/groups/thumbnail': return route.fulfill({body:groupIcon, contentType:'image/svg+xml'});
      case '/api/groups/chat': unread.group = 0; return json({messages:groupMessages,typingUsers:[]});
      case '/api/chat/attachment':
        if (route.request().method() === 'POST') {
          attachmentAttempts += 1;
          if (attachmentAttempts === 1) return json({ error: 'temporary' }, 503);
          const body = route.request().postDataBuffer()?.toString('latin1') ?? '';
          const attachmentName = body.match(/filename="([^"]+)"/)?.[1] || 'welcome-schedule.png';
          return json({ attachmentUrl: 'chat:qa-image', attachmentType: 'image/png', attachmentName }, 201);
        }
        if (url.searchParams.get('id') === 'qa-voice') return route.fulfill({ body: tinyWav(), contentType: 'audio/wav' });
        return route.fulfill({body:photo, contentType:'image/svg+xml'});
      case '/api/notifications': {
        const directItems = Object.entries(unread).filter(([id,n])=>id!=='group'&&n>0).map(([id,count])=>({type:'direct_message', href:'/messages?thread='+id, count}));
        return json({total:directItems.reduce((n,item)=>n+item.count,unread.group), directMessages:directItems.reduce((n,item)=>n+item.count,0), groupChat:unread.group,
          items:[...directItems,...(unread.group ? [{type:'group_chat',groupId:group.id,count:unread.group}] : [])]});
      }
      default: return json({});
    }
  });
}
(async () => {
  fs.mkdirSync(out,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHAT_CHROMIUM_EXECUTABLE, args:['--use-fake-device-for-media-stream']});
  try {
    const sizes = before ? [[1440,900],[390,844]] : [[1440,900],[1280,800],[768,900],[360,800],[390,844],[430,932]];
    for (const [width,height] of sizes) {
      if (widths.size && !widths.has(width)) continue;
      const page = await browser.newPage({viewport:{width,height},hasTouch:width<1024,isMobile:width<1024,permissions:['microphone']});
      page.setDefaultTimeout(65000);
      await fixture(page,false);
      const shot = async (label) => {
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({path:path.join(out,`${before?'before-':''}${width}-${label}.png`),animations:'disabled'});
      };
      await page.goto(origin + '/messages');
      await page.getByRole('button',{name:/Maya Bennett/}).waitFor();
      await shot('directory');
      if (!before && width === 1440) {
        const directorySearch = page.getByRole('searchbox', { name: 'Search chats or people' });
        await directorySearch.fill('Jordan');
        await page.getByRole('button', { name: /Jordan Ellis/ }).waitFor();
        await shot('directory-search');
        await directorySearch.fill('');
      }
      await page.getByRole('button',{name:/Maya Bennett/}).click();
      await page.getByText('I can prep the sign-in sheet before we start.',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Open picture'}).getByRole('img').evaluate(image => image.decode());
      await shot('direct');
      if (!before && [360, 390, 430].includes(width)) {
        const backBox = await page.getByRole('button', { name: 'Back to chats' }).boundingBox();
        assert(backBox && backBox.width >= 44 && backBox.height >= 44 && backBox.y >= 0);
        await shot('keyboard-closed');
        if (width !== 390) {
          const field = page.getByRole('textbox', { name: 'Message', exact: true });
          await field.focus();
          const visibleBottom = await page.evaluate(() => {
            const viewport = window.visualViewport;
            const height = viewport.height - 300;
            Object.defineProperty(viewport, 'height', { configurable: true, value: height });
            viewport.dispatchEvent(new Event('resize'));
            return height;
          });
          const composer = await field.boundingBox();
          assert(composer && composer.y + composer.height <= visibleBottom);
          await shot('keyboard-open');
          await page.evaluate(() => {
            Reflect.deleteProperty(window.visualViewport, 'height');
            window.visualViewport.dispatchEvent(new Event('resize'));
          });
        }
      }
      if (!before) {
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (width === 1440 || width === 390) {
          await page.getByRole('button',{name:'Open picture'}).click();
          await page.getByRole('dialog',{name:'Shared picture'}).getByRole('img').evaluate(image=>image.decode());
          await shot('attachment');
          await page.getByRole('button',{name:'Close picture'}).click();
          const row = page.locator('#chat-msg-qa-message-3');
          await row.getByText('I can prep the sign-in sheet before we start.',{exact:true}).click({button:'right'});
          const actions = page.getByRole('dialog',{name:'Message actions'});
          await actions.waitFor();
          await shot('actions');
          await actions.getByRole('button',{name:'Reply',exact:true}).click();
          await shot('reply');
          await page.getByRole('button',{name:/clear reply|cancel reply|remove reply/i}).click();
          await page.getByRole('button',{name:'Voice message'}).click();
          await page.getByText(/^Recording \d/).waitFor();
          await shot('voice-recording');
          await page.getByRole('button',{name:'Stop recording'}).click();
          await page.getByRole('button',{name:'Discard recording'}).click();
          const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5eUAAAAASUVORK5CYII=', 'base64');
          const photoInput = page.locator('input[type=file]').first();
          await photoInput.setInputFiles({ name: 'welcome-schedule.png', mimeType: 'image/png', buffer: png });
          await page.getByText('welcome-schedule.png', { exact: true }).waitFor();
          await shot('composer-attachment');
          if (width === 390) {
            await page.locator('input[capture=environment]').setInputFiles({ name: 'camera-check.png', mimeType: 'image/png', buffer: png });
            await page.getByText('camera-check.png', { exact: true }).waitFor();
            await shot('camera-attachment');
            await photoInput.setInputFiles({ name: 'welcome-schedule.png', mimeType: 'image/png', buffer: png });
            await page.getByText('welcome-schedule.png', { exact: true }).waitFor();
          }
          await page.getByRole('button',{name:'Conversation options'}).click();
          await page.getByRole('button',{name:'Search conversation'}).click();
          await page.getByRole('searchbox',{name:'Search this conversation'}).fill('copies');
          await page.getByRole('button',{name:'I’ll bring the extra copies on Saturday.',exact:true}).click();
          await page.locator('.chat-msg-highlight').waitFor();
          const field = page.getByRole('textbox',{name:'Message',exact:true});
          if (width === 390) {
            await field.focus();
            const visibleBottom = await page.evaluate(() => {
              const viewport = window.visualViewport;
              const height = viewport.height - 300;
              Object.defineProperty(viewport, 'height', {configurable:true, value:height});
              viewport.dispatchEvent(new Event('resize'));
              return height;
            });
            const composer = await field.boundingBox();
            assert(composer && composer.y + composer.height <= visibleBottom);
            await shot('keyboard-viewport-simulation');
            await shot('keyboard-open');
            await page.evaluate(() => {
              Reflect.deleteProperty(window.visualViewport,'height');
              window.visualViewport.dispatchEvent(new Event('resize'));
            });
          }
          await field.fill('Reject sample');
          await page.getByRole('button',{name:'Send',exact:true}).click();
          await page.getByText('Could not send sample.',{exact:true}).waitFor();
          assert.equal(await field.inputValue(), 'Reject sample');
          await page.getByText('welcome-schedule.png', { exact: true }).waitFor();
          await field.fill('Synthetic retry succeeded');
          await page.getByRole('button',{name:'Send',exact:true}).click();
          await page.locator('[id^="chat-msg-"]').getByText('Synthetic retry succeeded', {exact:true}).waitFor();
          assert.equal(await page.locator('[id^="chat-msg-"]').getByText('Synthetic retry succeeded', {exact:true}).count(), 1);
          if (width === 390) {
            await page.getByRole('button',{name:'Back to chats'}).click();
            await page.getByRole('navigation',{name:'Primary'}).waitFor();
          }
        }
        await page.goto(origin + '/messages?group=qa-group');
        await page.getByText('I can take the first shift.',{exact:true}).waitFor();
        await shot('group');
      }
      await page.close();
    }
    if (!before && (!widths.size || widths.has(1440))) {
      const page = await browser.newPage({viewport:{width:1440,height:900}});
      await fixture(page,true);
      await page.goto(origin + '/messages?thread=dm0');
      await page.getByText('I can prep the sign-in sheet before we start.',{exact:true}).waitFor();
      await page.screenshot({path:path.join(out,'1440-dark.png')});
      await page.close();
      const mobile = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      await fixture(mobile, true);
      await mobile.goto(origin + '/messages');
      await mobile.getByRole('button',{name:/Maya Bennett/}).waitFor();
      await mobile.screenshot({path:path.join(out,'390-dark-directory.png')});
      await mobile.goto(origin + '/messages?thread=dm0');
      await mobile.getByText('Private message', { exact: true }).waitFor();
      await mobile.locator('.messages-hub-voice-attachment audio').waitFor();
      await mobile.screenshot({path:path.join(out,'390-dark-direct.png')});
      await mobile.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
