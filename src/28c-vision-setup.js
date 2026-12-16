// ---------- Vision's first-run setup: one full-screen question at a time, skippable, resumable, bilingual ----------
// What Journalit sets up at the start (its settings show: display name, currency, journal folder, accounts and account types,
// instruments, setups, mistakes, session windows, checklist and goals, economic-calendar currencies, CSV broker), mapped to what
// Vision has. It is written fresh in Vision's own look: a tinted full-bleed canvas, huge thin type, hairline fields, mono labels.
// Progress is kept in settings.setupStep; settings.setupDone is 'done' or 'skipped'. Nothing is required.

const SETUP_STEPS = ['hello', 'obsidian', 'orient', 'screens', 'account', 'session', 'rules', 'day', 'import', 'review', 'numbers', 'data', 'look'];

/** The teaching text, [English name, Vietnamese name, English explanation, Vietnamese explanation] per row. A step named here
 *  shows its rows; `title` and `lead` head the steps that only teach. */
const SETUP_GUIDE = {
  screens: {
    title: ['What each', 'screen does', 'Mỗi màn hình', 'làm gì'],
    lead: ['Their names run along the top of Vision. Calendar is also listed in the left panel.', 'Tên các màn hình nằm ở trên cùng của Vision. Calendar cũng có trong bảng bên trái.'],
    rows: [
      ['Dashboard', 'Dashboard', 'Home: how you are doing now, your latest trades and what is left to set up.', 'Trang chính: bạn đang thế nào, các lệnh mới nhất và việc còn phải thiết lập.'],
      ['Journal', 'Journal', 'Every trade, day by day. Filter it, open a trade, review it.', 'Mọi lệnh, theo từng ngày. Lọc, mở lệnh, review lệnh.'],
      ['Analytics and Calendar', 'Analytics và Calendar', 'Where your money comes from and where it leaks: by setup, mistake, time and day.', 'Tiền đến từ đâu và rò ở đâu: theo setup, lỗi, giờ và ngày.'],
      ['Accounts', 'Accounts', 'Balances, prop firm limits and how close you are to each one.', 'Số dư, giới hạn của quỹ và bạn còn cách mỗi giới hạn bao xa.'],
      ['Strategy', 'Strategy', 'Your logic tree: the conditions that lead to a trade.', 'Cây logic của bạn: các điều kiện dẫn tới một lệnh.'],
      ['Study', 'Study', 'Your courses and lessons, with study time and music.', 'Khóa học và bài học, kèm thời gian học và nhạc.'],
      ['TrueVision', 'TrueVision', 'Option levels and a short brief for the day. It needs your own TrueVision key and goes online.', 'Mức option và bản tóm tắt ngắn cho ngày. Cần key TrueVision của bạn và có kết nối mạng.'],
    ],
  },
  account: {
    rows: [
      ['Balance and size', 'Số dư và quy mô', 'The starting balance is what your results and drawdown are measured from.', 'Số dư ban đầu là mốc để tính kết quả và drawdown.'],
      ['Prop firm limits', 'Giới hạn của quỹ', 'Daily loss, maximum drawdown and profit target. Check them against your firm: rules change.', 'Lỗ tối đa trong ngày, drawdown tối đa và mục tiêu lời. Đối chiếu với quỹ của bạn: luật có thể đổi.'],
      ['Demo accounts', 'Tài khoản demo', 'Mark practice and backtest accounts as demo, so they stay apart from live money.', 'Đánh dấu tài khoản tập và backtest là demo để tách khỏi tiền thật.'],
    ],
  },
  session: {
    rows: [
      ['Session window', 'Khung phiên', 'The right panel shows Prepare before it, Live during it and Ended after it.', 'Bảng bên phải hiện Chuẩn bị trước phiên, Đang giao dịch trong phiên và Đã xong sau phiên.'],
      ['Most trades a day', 'Số lệnh tối đa', 'Your own cap. The Trade Gate tells you to stop when you reach it.', 'Giới hạn của riêng bạn. Cổng vào lệnh bảo dừng khi bạn chạm mức này.'],
      ['Mistake stop', 'Dừng vì lỗi', 'Tap each mistake as it happens. At this count Vision tells you to stop. 0 turns it off.', 'Bấm mỗi lỗi ngay khi mắc. Đủ số này Vision bảo bạn dừng. 0 là tắt.'],
    ],
  },
  rules: {
    rows: [
      ['Setups', 'Setup', 'The patterns you are allowed to trade. Keep the list short, so each one gets enough trades to judge.', 'Các mẫu bạn được phép vào lệnh. Giữ danh sách ngắn để mỗi mẫu có đủ lệnh mà đánh giá.'],
      ['Mistakes', 'Lỗi', 'The habits that cost you, named plainly: chased, moved stop, oversized.', 'Thói quen làm bạn mất tiền, gọi thẳng tên: đuổi giá, dời stop, vào quá lớn.'],
    ],
  },
  day: {
    title: ['A trading', 'day', 'Một ngày', 'giao dịch'],
    lead: ['The same order every day. The Session panel on the right follows it with you.', 'Cùng một thứ tự mỗi ngày. Bảng Session bên phải đi cùng bạn.'],
    rows: [
      ['Before the open', 'Trước giờ mở cửa', 'Tick your checklist and check the economic calendar.', 'Tick checklist và xem lịch kinh tế.'],
      ['Before each entry', 'Trước mỗi lệnh', 'Run the Trade Gate: a few yes or no questions that end in go, wait or stop.', 'Chạy Cổng vào lệnh: vài câu có hoặc không, kết thúc bằng vào, chờ hoặc dừng.'],
      ['After a mistake', 'Sau một lỗi', 'Tap it in the panel while it is fresh.', 'Bấm vào lỗi đó trong bảng khi còn nhớ rõ.'],
      ['After the close', 'Sau phiên', 'Review each trade, then write the day review.', 'Review từng lệnh, rồi viết review ngày.'],
      ['End of the week', 'Cuối tuần', 'Read the week: what repeated, and the one thing to change.', 'Đọc lại cả tuần: điều gì lặp lại, và một việc cần đổi.'],
    ],
  },
  import: {
    rows: [
      ['Export from your platform', 'Xuất từ nền tảng', 'Pick the platform in the import window: it shows where that export is found.', 'Chọn nền tảng trong cửa sổ nhập: ở đó chỉ chỗ lấy tệp xuất.'],
      ['Check the preview', 'Xem trước', 'Check the account, the times and the P&L against your platform before you confirm.', 'Đối chiếu tài khoản, giờ và P&L với nền tảng trước khi xác nhận.'],
      ['Scaling in or out', 'Vào hoặc thoát từng phần', 'The command Combine trades joins partial fills into one trade.', 'Lệnh Gộp lệnh nối các phần khớp thành một lệnh.'],
    ],
  },
  review: {
    title: ['Review every', 'trade', 'Review từng', 'lệnh'],
    lead: ['Logging says what happened. The review says why, and it is what your statistics learn from.', 'Ghi lệnh cho biết chuyện gì xảy ra. Review cho biết vì sao, và thống kê học từ đó.'],
    rows: [
      ['Guided questions', 'Câu hỏi dẫn dắt', 'One at a time, about two minutes. They change with a win or a loss.', 'Từng câu một, khoảng hai phút. Câu hỏi khác nhau khi thắng hay thua.'],
      ['Setups, mistakes and rules', 'Setup, lỗi và luật', 'Tag the trade, then tick the rules of that setup you kept.', 'Gắn thẻ cho lệnh, rồi tick các luật của setup mà bạn đã giữ.'],
      ['Review queue', 'Hàng chờ review', 'Trades still waiting are listed there, so none is forgotten.', 'Lệnh chưa review nằm ở đó, không lệnh nào bị quên.'],
      ['Honest beats complete', 'Thật hơn đủ', 'A short true answer is worth more than a long polite one.', 'Một câu trả lời ngắn mà thật hơn một câu dài cho đẹp.'],
    ],
  },
  numbers: {
    title: ['Reading your', 'numbers', 'Đọc các', 'con số'],
    lead: ['Judge them over many trades, never over one day.', 'Đánh giá trên nhiều lệnh, đừng trên một ngày.'],
    rows: [
      ['Net P&L', 'P&L ròng', 'What you made or lost after fees.', 'Tiền lời hoặc lỗ sau phí.'],
      ['R multiple', 'R', 'The result counted in units of what you risked. It needs a stop on the trade.', 'Kết quả tính theo số lần mức rủi ro. Lệnh cần có stop.'],
      ['Win rate', 'Tỷ lệ thắng', 'How often you win. It means little without the size of wins and losses.', 'Bạn thắng bao nhiêu phần. Ít ý nghĩa nếu không xét độ lớn lời và lỗ.'],
      ['Expectancy', 'Kỳ vọng', 'The average result of one trade. Above zero, the habit pays.', 'Kết quả trung bình một lệnh. Trên 0 là cách đánh đang có lời.'],
      ['Profit factor', 'Profit factor', 'Money won divided by money lost. Below 1 you are losing.', 'Tiền thắng chia tiền thua. Dưới 1 là đang lỗ.'],
      ['Drawdown', 'Drawdown', 'The fall from your highest balance. Prop firms close accounts on it.', 'Mức giảm từ số dư cao nhất. Quỹ đóng tài khoản theo con số này.'],
    ],
  },
  data: {
    title: ['Your data and your', 'limits', 'Dữ liệu và', 'giới hạn'],
    lead: ['Know where your journal is, and set a brake before you need it.', 'Biết nhật ký nằm ở đâu, và đặt phanh trước khi cần.'],
    rows: [
      ['Plain notes', 'Ghi chú thường', 'Trades and reviews are Markdown files in your vault. Back up the vault and you have them all.', 'Lệnh và review là tệp Markdown trong vault. Sao lưu vault là giữ được tất cả.'],
      ['What goes online', 'Gì có kết nối mạng', 'Only optional features, such as charts, the calendar, music and TrueVision.', 'Chỉ các tính năng tùy chọn, như biểu đồ, lịch kinh tế, nhạc và TrueVision.'],
      ['Sharing', 'Chia sẻ', 'Share cards make pictures; Share for review packs trades for a mentor. Hide P&L keeps money off screen.', 'Thẻ chia sẻ tạo hình; Chia sẻ để review đóng gói lệnh cho mentor. Ẩn P&L để không hiện tiền.'],
      ['Circuit breaker', 'Ngắt mạch', 'A forced 5 minute break after too many losses in a row or too much lost today. Off until you turn it on.', 'Buộc nghỉ 5 phút khi thua liên tiếp quá nhiều hoặc lỗ trong ngày quá mức. Tắt cho tới khi bạn bật.'],
    ],
  },
  look: {
    rows: [
      ['Jump or do', 'Nhảy tới hoặc làm', 'Open Obsidian\'s command list (Cmd or Ctrl + P) and type Vision: every screen and action is there.', 'Mở danh sách lệnh của Obsidian (Cmd hoặc Ctrl + P) và gõ Vision: mọi màn hình và thao tác đều ở đó.'],
      ['Panels at the edges', 'Bảng ở mép', 'On a computer, move the pointer to the left or right edge to bring the panels out.', 'Trên máy tính, đưa chuột tới mép trái hoặc phải để hiện các bảng.'],
    ],
  },
};

class VisionSetup {
  /** `at`: a step name to open on (from the Getting Started list on Home). */
  constructor(plugin, at) {
    this.plugin = plugin;
    const s = plugin.settings;
    this.newToObsidian = !!s.setupNewToObsidian;
    const named = at ? this.list().indexOf(at) : -1;
    const kept = this.list().indexOf(s.setupAt); // resume by step name: the list changes with the Obsidian answer, an index would drift
    this.step = named >= 0 ? named : s.setupDone ? 0 : kept >= 0 ? kept : Math.max(0, Math.min(this.list().length - 1, Number(s.setupStep) || 0)); // a finished setup starts over; a paused one resumes
    this.accountName = '';
  }
  /** The steps in use: the orientation only for someone new to Obsidian. */
  list() { return SETUP_STEPS.filter((n) => n !== 'orient' || this.newToObsidian); }
  open() {
    if (typeof document === 'undefined' || document.getElementById('tvj-setup')) return;
    const root = this.root = document.createElement('div');
    root.id = 'tvj-setup';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    document.body.appendChild(root);
    this.key = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-container')) this.leave('skipped'); };
    document.addEventListener('keydown', this.key);
    // on a phone, a small Vision glyph peeks out from under the Dynamic Island (shown by CSS only there; the "VISION" text stays in the top row)
    const peek = this.peek = document.createElement('div');
    peek.className = 'tvj-island-mark';
    peek.setAttribute('aria-hidden', 'true');
    peek.appendChild(liquidLogo(26));
    document.body.appendChild(peek);
    root.addEventListener('scroll', () => peek.classList.toggle('is-tucked', root.scrollTop > 8), { passive: true });
    this.render();
    window.requestAnimationFrame(() => root.classList.add('is-in'));
  }
  async save() { await this.plugin.saveData(this.plugin.settings); }
  async leave(state) {
    const s = this.plugin.settings;
    if (state === 'done') this.passed(this.list()[this.step]); // Finish passes the last step too
    if (state && !(state === 'skipped' && s.setupDone === 'done')) s.setupDone = state; // leaving a finished setup early does not undo it
    s.setupStep = state ? 0 : this.step;
    s.setupAt = state ? '' : this.list()[this.step] || '';
    s.guideShown = true;
    await this.save();
    document.removeEventListener('keydown', this.key);
    this.root.classList.remove('is-in');
    if (this.peek) this.peek.classList.add('is-tucked', 'is-gone');
    window.setTimeout(() => { this.root.remove(); if (this.peek) this.peek.remove(); }, 700);
    this.plugin.refreshViews();
  }
  /** Going on from a step counts as having done it (a step that keeps its default, like the session window, writes nothing else). */
  passed(name) { const s = this.plugin.settings; s.setupSeen = { ...(s.setupSeen || {}), [name]: true }; }
  go(n) { if (n > this.step) this.passed(this.list()[this.step]); this.step = Math.max(0, Math.min(this.list().length - 1, n)); this.plugin.settings.setupStep = this.step; this.plugin.settings.setupAt = this.list()[this.step] || ''; this.save(); this.render(); this.root && (this.root.scrollTop = 0); }
  render() {
    const root = this.root, s = this.plugin.settings, plugin = this.plugin, vi = LANG === 'vi';
    const say = (en, v) => (vi ? v : en);
    root.empty();
    const steps = this.list(), name = steps[this.step];
    root.style.left = ''; // the orientation step may have moved the canvas aside to show the left panel
    root.setAttribute('data-step', name);
    const top = root.createDiv({ cls: 'tvj-setup-top' });
    top.createSpan({ cls: 'tvj-setup-mono', text: `${String(this.step + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}` });
    top.createSpan({ cls: 'tvj-setup-mono', text: 'VISION' });
    const skip = top.createEl('button', { cls: 'tvj-setup-mono tvj-setup-skip', text: say('Skip setup', 'Bỏ qua'), attr: { type: 'button' } });
    skip.addEventListener('click', () => this.leave('skipped'));
    const body = root.createDiv({ cls: 'tvj-setup-body' });
    // a huge thin headline; the accent word in heavier Inter Tight
    const title = (lead, accent, viLead, viAccent) => {
      const h = body.createEl('h1', { cls: 'tvj-setup-title' });
      h.appendText(`${say(lead, viLead)} `);
      h.createEl('em', { text: say(accent, viAccent) });
    };
    const lead = (en, v) => body.createEl('p', { cls: 'tvj-setup-lead', text: say(en, v) });
    const field = (label) => { const f = body.createDiv({ cls: 'tvj-setup-field' }); f.createSpan({ cls: 'tvj-setup-mono', text: label }); return f; };
    const input = (f, value, ph, on, type = 'text') => {
      const i = f.createEl('input', { cls: 'tvj-setup-input', attr: { type, placeholder: ph } });
      i.value = value;
      i.addEventListener('change', () => on(i.value));
      return i;
    };
    const area = (f, value, on) => {
      const a = f.createEl('textarea', { cls: 'tvj-setup-area', attr: { rows: '6', spellcheck: 'false' } });
      a.value = value;
      a.addEventListener('change', () => on(a.value));
      return a;
    };
    const btn = (parent, en, v, run, cta) => { const b = parent.createEl('button', { cls: `tvj-setup-btn${cta ? ' is-cta' : ''}`, text: say(en, v), attr: { type: 'button' } }); b.addEventListener('click', run); return b; };
    const lines = (text) => String(text).split('\n').map((x) => x.trim()).filter(Boolean);

    const guide = SETUP_GUIDE[name];
    const rows = () => {
      const list = body.createDiv({ cls: 'tvj-setup-list' });
      guide.rows.forEach(([en, v, den, dv], i) => {
        const li = list.createDiv({ cls: 'tvj-setup-row is-tall' });
        li.createSpan({ cls: 'tvj-setup-mono', text: String(i + 1).padStart(2, '0') });
        const t = li.createDiv({ cls: 'tvj-setup-rowtext' });
        t.createDiv({ text: say(en, v) });
        t.createDiv({ cls: 'tvj-setup-note', text: say(den, dv) });
      });
    };

    if (name === 'hello') {
      title('A quiet place to', 'review', 'Một nơi yên tĩnh để', 'review');
      lead(`${steps.length} short steps set up your journal and show how each part works. Every one can be skipped, and you can come back from Settings at any time.`, `${steps.length} bước ngắn để thiết lập nhật ký và hiểu từng phần. Bước nào cũng bỏ qua được, và bạn có thể quay lại từ Cài đặt bất cứ lúc nào.`);
      const f1 = field(say('Your name', 'Tên của bạn'));
      input(f1, s.profileName && s.profileName !== 'Trader' ? s.profileName : '', 'Trader', async (v) => { s.profileName = v.trim() || 'Trader'; await this.save(); });
      const f2 = field(say('Language', 'Ngôn ngữ'));
      const row = f2.createDiv({ cls: 'tvj-setup-choices' });
      for (const [v, t] of [['auto', 'Auto'], ['en', 'English'], ['vi', 'Tiếng Việt']]) {
        const b = row.createEl('button', { cls: `tvj-setup-choice${(s.language || 'auto') === v ? ' is-on' : ''}`, text: t, attr: { type: 'button' } });
        b.addEventListener('click', async () => { s.language = v; plugin.applyLanguage(); await this.save(); this.render(); });
      }
    } else if (name === 'obsidian') {
      title('Have you used', 'Obsidian', 'Bạn đã dùng', 'Obsidian chưa');
      lead('Vision runs inside Obsidian. If it is new to you, one short screen shows where things are; otherwise it is skipped.', 'Vision chạy trong Obsidian. Nếu bạn chưa quen, một màn hình ngắn sẽ chỉ chỗ mọi thứ; nếu đã quen thì bỏ qua.');
      const cards = body.createDiv({ cls: 'tvj-setup-cards' });
      for (const [fresh, en, v, den, dv] of [[false, 'Yes, I know my way around', 'Rồi, tôi quen rồi', 'Skip the orientation.', 'Bỏ qua phần giới thiệu.'], [true, 'No, I am new to Obsidian', 'Chưa, tôi mới dùng', 'One short screen, no tour.', 'Một màn hình ngắn, không tour.']]) {
        const c = cards.createEl('button', { cls: `tvj-setup-card${this.newToObsidian === fresh && s.setupNewToObsidian !== undefined ? ' is-on' : ''}`, attr: { type: 'button' } });
        c.createSpan({ cls: 'tvj-setup-card-title', text: say(en, v) });
        c.createSpan({ cls: 'tvj-setup-mono', text: say(den, dv) });
        c.addEventListener('click', async () => { this.newToObsidian = fresh; s.setupNewToObsidian = fresh; await this.save(); this.go(this.step + 1); });
      }
    } else if (name === 'orient') {
      title('Four things to', 'know', 'Bốn điều cần', 'biết');
      lead('That is all you need to use Vision.', 'Chỉ cần vậy là dùng được Vision.');
      const list = body.createDiv({ cls: 'tvj-setup-list' });
      const items = [
        ['Vision lives inside Obsidian', 'Vision nằm trong Obsidian', 'No need to learn Obsidian first: this is a Vision screen.', 'Không cần học Obsidian trước: đây là màn hình của Vision.'],
        ['The left panel is how you move around', 'Bảng bên trái để di chuyển', 'Every screen, your reviews and a search are listed there.', 'Mọi màn hình, các review và ô tìm kiếm đều ở đó.'],
        ['Screens open as tabs', 'Màn hình mở thành tab', 'Switch between them at the top, like this one.', 'Chuyển giữa chúng ở trên cùng, như màn hình này.'],
        ['Your journal stays in your vault', 'Nhật ký nằm trong vault của bạn', 'Trades and reviews are plain notes on your computer.', 'Lệnh và review là ghi chú thường trên máy bạn.'],
      ];
      items.forEach(([en, v, den, dv], i) => {
        const li = list.createDiv({ cls: 'tvj-setup-row is-tall' });
        li.createSpan({ cls: 'tvj-setup-mono', text: String(i + 1).padStart(2, '0') });
        const t = li.createDiv({ cls: 'tvj-setup-rowtext' });
        t.createDiv({ text: say(en, v) });
        t.createDiv({ cls: 'tvj-setup-mono', text: say(den, dv) });
      });
      const row = body.createDiv({ cls: 'tvj-setup-actions' });
      const show = btn(row, 'Show me the left panel', 'Chỉ cho tôi bảng bên trái', async () => {
        await plugin.openSidebar();
        // leave the left panel in view: the setup canvas steps aside for it
        const left = plugin.app.workspace.leftSplit && plugin.app.workspace.leftSplit.containerEl;
        if (left && left.getBoundingClientRect) root.style.left = `${Math.round(left.getBoundingClientRect().right)}px`;
        show.setText(say('It is on the left. This screen stays open.', 'Nó ở bên trái. Màn hình này vẫn mở.'));
      }, true);
    } else if (guide && guide.title) {
      title(...guide.title);
      lead(...guide.lead);
      rows();
    } else if (name === 'account') {
      title('Which account do you', 'trade', 'Bạn giao dịch trên tài khoản', 'nào');
      lead('Accounts hold trades, balances and a prop firm\'s rules. Add the one you trade now; the firm and plan fill in its limits. One account at a time is enough.', 'Tài khoản chứa lệnh, số dư và luật của quỹ. Thêm tài khoản bạn đang giao dịch; quỹ và gói sẽ điền sẵn các giới hạn. Một tài khoản là đủ.');
      const f = field(say('Account name', 'Tên tài khoản'));
      const i = input(f, this.accountName, '50K Combine #1', (v) => { this.accountName = v; });
      i.addEventListener('input', () => { this.accountName = i.value; });
      const row = body.createDiv({ cls: 'tvj-setup-actions' });
      btn(row, 'Add account', 'Thêm tài khoản', () => {
        const n = this.accountName.trim();
        if (!n || /[,:\n]/.test(n)) { notify(n ? 'Account names cannot contain commas or colons.' : 'Type a name for the account.'); return; }
        const add = new AddAccountModal(plugin.app, plugin, () => this.render());
        add.name = n;
        this.accountName = '';
        add.onClose = () => { add.contentEl.empty(); this.render(); };
        add.open();
      }, true);
      const have = s.accounts || [];
      if (have.length) {
        const list = body.createDiv({ cls: 'tvj-setup-list' });
        const shownAcc = this.allAccounts ? have : have.slice(-5); // the newest five; the rest behind one line
        for (const a of shownAcc) {
          const info = (s.accountInfo || {})[a] || {};
          const li = list.createDiv({ cls: 'tvj-setup-row' });
          li.createSpan({ text: a });
          li.createSpan({ cls: 'tvj-setup-mono', text: info.rules ? [info.rules.firm, info.rules.challenge].filter(Boolean).join(' · ') : say('no rules yet', 'chưa có luật') });
        }
        if (have.length > 5) {
          const more = list.createEl('button', { cls: 'tvj-setup-mono tvj-setup-skip', text: this.allAccounts ? say('Show fewer', 'Hiện ít hơn') : say(`Show all ${have.length}`, `Hiện cả ${have.length}`), attr: { type: 'button' } });
          more.addEventListener('click', () => { this.allAccounts = !this.allAccounts; this.render(); });
        }
      }
    } else if (name === 'session') {
      title('When do you', 'trade', 'Bạn giao dịch', 'khi nào');
      lead('Your session window, in New York time (ETH). Vision shows it in Vietnam time too, and counts down to it in the panel on the right. Nothing starts by itself.', 'Khung phiên của bạn, theo giờ New York (ETH). Vision cũng hiển thị theo giờ Việt Nam và đếm ngược ở bảng bên phải. Không có gì tự khởi động.');
      const row = body.createDiv({ cls: 'tvj-setup-pair' });
      const vn = body.createDiv({ cls: 'tvj-setup-mono tvj-setup-vn' });
      const paint = () => {
        const w = sessionPhase({ start: s.sessionStart, end: s.sessionEnd });
        vn.setText(`NY ${clockIn(w.startMs, 'America/New_York')}–${clockIn(w.endMs, 'America/New_York')}  ·  VN ${clockIn(w.startMs, 'Asia/Ho_Chi_Minh')}–${clockIn(w.endMs, 'Asia/Ho_Chi_Minh')}`);
      };
      const f1 = row.createDiv({ cls: 'tvj-setup-field' }); f1.createSpan({ cls: 'tvj-setup-mono', text: say('Opens (NY)', 'Mở (NY)') });
      input(f1, sessionClock(s.sessionStart, SESSION_DEFAULT.start), '09:30', async (v) => { s.sessionStart = sessionClock(v, SESSION_DEFAULT.start); await this.save(); this.render(); });
      const f2 = row.createDiv({ cls: 'tvj-setup-field' }); f2.createSpan({ cls: 'tvj-setup-mono', text: say('Ends (NY)', 'Kết thúc (NY)') });
      input(f2, sessionClock(s.sessionEnd, SESSION_DEFAULT.end), '12:00', async (v) => { s.sessionEnd = sessionClock(v, SESSION_DEFAULT.end); await this.save(); this.render(); });
      paint();
      const row2 = body.createDiv({ cls: 'tvj-setup-pair' });
      const f3 = row2.createDiv({ cls: 'tvj-setup-field' }); f3.createSpan({ cls: 'tvj-setup-mono', text: say('Most trades a day', 'Số lệnh tối đa mỗi ngày') });
      input(f3, String(s.maxTradesPerDay ?? 3), '3', async (v) => { const k = Math.round(Number(v)); s.maxTradesPerDay = Number.isFinite(k) && k >= 0 ? k : 3; await this.save(); }, 'number');
      const f4 = row2.createDiv({ cls: 'tvj-setup-field' }); f4.createSpan({ cls: 'tvj-setup-mono', text: say('Stop after this many mistakes', 'Dừng sau số lỗi này') });
      input(f4, String(s.mistakeStop || 0), '0 = off', async (v) => { const k = Math.round(Number(v)); s.mistakeStop = Number.isFinite(k) && k >= 0 ? k : 0; await this.save(); }, 'number');
    } else if (name === 'rules') {
      title('Your setups and', 'rules', 'Setup và', 'luật của bạn');
      lead('One name a line. Setups and mistakes become the tags in every review; the checklist is what you tick before trading. Edit freely, or keep the starter lists.', 'Mỗi dòng một tên. Setup và lỗi trở thành thẻ trong mọi review; checklist là thứ bạn tick trước khi vào lệnh. Sửa thoải mái, hoặc giữ danh sách mẫu.');
      const grid = body.createDiv({ cls: 'tvj-setup-triple' });
      const col = (label, value, on) => { const f = grid.createDiv({ cls: 'tvj-setup-field' }); f.createSpan({ cls: 'tvj-setup-mono', text: label }); area(f, value, on); };
      const keep = async (key, v) => { s.tagPresets = { ...(s.tagPresets || {}), [key]: uniqueTags(lines(v)) }; await this.save(); };
      col(say('Setups', 'Setup'), presetTags(s, 'setups').join('\n'), (v) => keep('setups', v));
      col(say('Mistakes', 'Lỗi'), presetTags(s, 'mistakes').join('\n'), (v) => keep('mistakes', v));
      col(say('Before you trade', 'Trước khi vào lệnh'), railChecklist(s, '').items.join('\n'), async (v) => { s.railChecklist = lines(v).slice(0, 12); s.railChecked = null; await this.save(); });
    } else if (name === 'import') {
      title('Bring your', 'trades', 'Đưa các', 'lệnh vào');
      lead('Import a platform export, log a single trade, or start empty. Importing maps a CSV to an account and shows a preview first.', 'Nhập tệp xuất từ nền tảng, ghi một lệnh, hoặc bắt đầu trống. Nhập sẽ ánh xạ CSV vào tài khoản và xem trước trước.');
      const row = body.createDiv({ cls: 'tvj-setup-actions' });
      btn(row, 'Import trades', 'Nhập lệnh từ tệp', () => new ImportCsvModal(plugin.app, plugin).open(), true);
      btn(row, 'Log a trade', 'Ghi một lệnh', () => new NewTradeModal(plugin.app, plugin).open());
      const n = plugin.getTrades().length;
      if (n) body.createDiv({ cls: 'tvj-setup-mono', text: say(`${n} trades in your journal`, `Đã có ${n} lệnh trong nhật ký`) });
    } else {
      title('Make it', 'yours', 'Làm cho nó', 'của bạn');
      lead('Pick a theme, an accent and a background. The left panel lists every screen; the right panel holds the session, the mistake count and the Trade Gate.', 'Chọn chủ đề, màu nhấn và nền. Bảng trái liệt kê mọi màn hình; bảng phải chứa phiên, số lỗi và Cổng vào lệnh.');
      const row = body.createDiv({ cls: 'tvj-setup-actions' });
      btn(row, 'Theme and colours', 'Giao diện và màu sắc', () => plugin.openStyle());
      btn(row, 'Open the right panel', 'Mở bảng bên phải', () => plugin.openTodayPanel());
    }
    if (guide && !guide.title) rows(); // the steps that set something up explain it underneath
    const nav = body.createDiv({ cls: 'tvj-setup-nav' });
    if (this.step > 0) btn(nav, 'Back', 'Quay lại', () => this.go(this.step - 1));
    if (this.step < steps.length - 1) btn(nav, 'Next', 'Tiếp', () => this.go(this.step + 1), true);
    else btn(nav, 'Finish', 'Hoàn tất', async () => { await this.leave('done'); plugin.openScreen(VIEW_TYPE); }, true);
    if (LANG === 'vi') localize(root);
  }
}

/** The Getting Started list on Vision's Home. A step is done when the data says so, or (for steps whose default is fine: the session
 *  window and the setups, mistakes and checklist) when the user went on from it in the setup (settings.setupSeen). Nothing is ticked by hand.
 *  Returns [{ key, en, vi, done, step }]; `step` names the setup step that does it. */
function startItems(settings, tradeCount) {
  const s = settings || {}, seen = s.setupSeen || {};
  return [
    { key: 'account', en: 'Add the account you trade', vi: 'Thêm tài khoản bạn giao dịch', done: (s.accounts || []).length > 0, step: 'account' },
    { key: 'trades', en: 'Bring in your trades', vi: 'Đưa các lệnh vào', done: tradeCount > 0, step: 'import' },
    { key: 'session', en: 'Set your session window', vi: 'Đặt khung phiên của bạn', done: !!(s.sessionStart || s.sessionEnd || seen.session), step: 'session' },
    { key: 'rules', en: 'Write your setups, mistakes and checklist', vi: 'Viết setup, lỗi và checklist của bạn', done: !!(s.tagPresets || (Array.isArray(s.railChecklist) && s.railChecklist.length) || Object.keys(s.setupRules || {}).length || seen.rules), step: 'rules' },
  ];
}

/** Draws the Getting Started card into `root` unless everything is done or it was hidden. `redraw` runs after Hide. */
function renderGettingStarted(root, plugin, tradeCount, redraw) {
  const s = plugin.settings, vi = LANG === 'vi';
  const items = startItems(s, tradeCount);
  const left = items.filter((i) => !i.done);
  plugin.startSig = items.map((i) => (i.done ? 1 : 0)).join(''); // what Home last drew: see startStale
  if (!left.length || s.startHidden) return;
  const box = root.createDiv({ cls: 'vk-start' });
  const head = vkListHead(box, tx('Getting started'));
  vkLabel(head, `${items.length - left.length}/${items.length}`);
  for (const it of items) vkListRow(box, it.done ? 'check' : 'circle', vi ? it.vi : it.en, () => new VisionSetup(plugin, it.step).open(), { done: it.done });
  vkButton(box, tx('Hide'), async () => { s.startHidden = true; await plugin.saveData(s); redraw(); }, { kind: 'quiet', cls: 'vk-start-hide' });
}
