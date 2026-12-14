// ---------- first-run setup and product tour ----------

/** A guided setup and tour of the main workflows. Setup is optional, every step can be skipped, and it can be
 *  reopened from the command palette or plugin settings. It opens automatically only on a first install. */
class WelcomeGuideModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.step = 0;
    this.accountName = '';
  }
  onOpen() {
    this.modalEl.addClass('tvj-guide-modal');
    this.render();
  }
  async save() { await this.plugin.saveData(this.plugin.settings); this.plugin.refreshViews(); }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    const s = this.plugin.settings, vi = LANG === 'vi';
    const say = (en, v) => (vi ? v : en);
    const steps = 10;
    const dots = contentEl.createDiv({ cls: 'tvj-guide-dots', attr: { 'aria-label': say(`Step ${this.step + 1} of ${steps}`, `Bước ${this.step + 1} / ${steps}`) } });
    for (let i = 0; i < steps; i++) dots.createSpan({ cls: `tvj-guide-dot${i === this.step ? ' is-on' : i < this.step ? ' is-done' : ''}` });
    const body = contentEl.createDiv({ cls: 'tvj-guide-body' });
    const h = (en, v) => { const el = body.createEl('h2'); const t = say(en, v), words = t.trim().split(/\s+/); if (vi || words.length < 2) { el.setText(t); return el; } el.appendText(`${words.slice(0, -1).join(' ')} `); el.createEl('em', { cls: 'tvj-accent-word', text: words[words.length - 1] }); return el; }; // the last word in the accent, as every dialog's title
    const p = (en, v, cls = 'tvj-muted') => body.createEl('p', { cls, text: say(en, v) });
    const button = (parent, en, v, run, cta) => { const b = parent.createEl('button', { text: say(en, v), cls: cta ? 'mod-cta' : '' }); b.addEventListener('click', run); return b; };
    const list = (items) => {
      const ul = body.createEl('ul', { cls: 'tvj-guide-feature-list' });
      for (const [en, v] of items) ul.createEl('li', { text: say(en, v) });
      return ul;
    };
    const actions = () => body.createDiv({ cls: 'tvj-guide-actions' });
    const openView = (type) => { this.close(); this.plugin.openView(type); };
    if (this.step === 0) {
      h(`Welcome to ${brandName()}`, `Chào mừng đến với ${brandName()}`);
      p('This is a trading workspace built around your own notes. Log or import trades, review each session, track accounts and build a repeatable process. Your journal stays in this Obsidian vault.', 'Đây là không gian giao dịch dựa trên ghi chú của bạn. Ghi hoặc nhập lệnh, review từng phiên, theo dõi tài khoản và xây dựng quy trình nhất quán. Nhật ký được lưu trong vault Obsidian này.');
      list([
        ['Trades, day plans, reviews and gym sessions are saved as Markdown files you can open and edit in Obsidian.', 'Lệnh, kế hoạch ngày, review và buổi tập được lưu thành tệp Markdown để bạn mở và chỉnh sửa trong Obsidian.'],
        ['Account settings, preferences and layout choices are stored with this vault. Back up the whole vault to keep everything.', 'Cài đặt tài khoản, tuỳ chọn và bố cục được lưu cùng vault này. Sao lưu toàn bộ vault để giữ mọi dữ liệu.'],
      ]);
      const row = body.createDiv({ cls: 'tvj-guide-field' });
      row.createSpan({ text: say('Language', 'Ngôn ngữ') });
      const pick = row.createEl('select', { cls: 'dropdown' });
      for (const [v, t] of [['auto', 'Auto'], ['en', 'English'], ['vi', 'Tiếng Việt']]) pick.createEl('option', { value: v, text: t });
      pick.value = s.language || 'auto';
      pick.addEventListener('change', async () => { s.language = pick.value; this.plugin.applyLanguage(); await this.save(); rerender(this); });
    } else if (this.step === 1) {
      h('Set up your profile', 'Thiết lập hồ sơ');
      p('Your display name appears in the Lobby and on share cards. You can change it later in Vision settings.', 'Tên hiển thị xuất hiện ở Sảnh và trên thẻ chia sẻ. Bạn có thể đổi sau trong cài đặt Vision.');
      const input = body.createEl('input', { type: 'text', cls: 'tvj-guide-input', attr: { placeholder: 'Trader', 'aria-label': say('Your name', 'Tên của bạn') } });
      input.value = s.profileName && s.profileName !== 'Trader' ? s.profileName : '';
      input.addEventListener('change', async () => { s.profileName = input.value.trim() || 'Trader'; await this.save(); });
      window.setTimeout(() => input.focus(), 0);
    } else if (this.step === 2) {
      h('Add your account', 'Thêm tài khoản');
      p('Accounts keep trades, balances, challenge rules, costs and payouts organized. Add a prop-firm account to fill in a starting set of rules, or choose a personal account.', 'Tài khoản giúp sắp xếp lệnh, số dư, luật thử thách, chi phí và payout. Thêm tài khoản quỹ để điền sẵn một bộ luật, hoặc chọn tài khoản cá nhân.');
      list([
        ['Use a clear name such as “50K Combine #1” so you can identify it when logging or importing a trade.', 'Đặt tên dễ nhận biết, ví dụ “50K Combine #1”, để chọn đúng khi ghi hoặc nhập lệnh.'],
        ['Open Accounts → Balances and status to enter balances, adjust rules, mark a challenge passed or breached, and record payouts.', 'Mở Tài khoản → Số dư và trạng thái để nhập số dư, chỉnh luật, đánh dấu thử thách đã đạt hoặc vi phạm, và ghi payout.'],
      ]);
      const row = body.createDiv({ cls: 'tvj-guide-field' });
      const input = row.createEl('input', { type: 'text', cls: 'tvj-guide-input', attr: { placeholder: '50K Combine #1', 'aria-label': say('Account name', 'Tên tài khoản') } });
      input.value = this.accountName;
      input.addEventListener('input', () => { this.accountName = input.value; });
      button(row, 'Add account', 'Thêm tài khoản', async () => {
        const name = this.accountName.trim();
        if (!name || /[,:\n]/.test(name)) { notify(name ? 'Account names cannot contain commas or colons.' : 'Type a name for the account.'); return; }
        // the same window as + Account: the firm, challenge and step come with it
        const add = new AddAccountModal(this.app, this.plugin, () => rerender(this));
        add.name = name;
        this.accountName = '';
        add.onClose = () => { add.contentEl.empty(); this.render(); };
        add.open();
      }, true);
      const have = (s.accounts || []);
      if (have.length) {
        const list = body.createDiv({ cls: 'tvj-guide-accounts' });
        for (const a of have) {
          const info = (s.accountInfo || {})[a] || {};
          const item = list.createDiv({ cls: 'tvj-guide-account' });
          item.createSpan({ text: a });
          item.createSpan({ cls: 'tvj-muted', text: info.rules ? [info.rules.firm, info.rules.challenge].filter(Boolean).join(' · ') : say('no rules yet', 'chưa có luật') });
          button(item, info.rules ? 'Rules' : 'Set rules', info.rules ? 'Luật' : 'Đặt luật', () => new ChallengeRulesModal(this.app, this.plugin, a, () => rerender(this)).open());
        }
      }
    } else if (this.step === 3) {
      h('Add trades your way', 'Thêm lệnh theo cách của bạn');
      p('Start with a platform export, a single manual entry, or a day total when you only know the session result.', 'Bắt đầu bằng tệp xuất từ nền tảng, ghi thủ công một lệnh, hoặc nhập tổng kết quả ngày nếu bạn chỉ có số liệu của cả phiên.');
      list([
        ['Import trades maps a CSV to an account. Review the preview and mapping before saving.', 'Nhập lệnh ánh xạ tệp CSV vào tài khoản. Xem lại bản xem trước và các cột trước khi lưu.'],
        ['New trade records the symbol, side, time, entry and exits, fees, plan, grade, notes and screenshots. Partial exits and scale-ins are supported.', 'Lệnh mới ghi mã, chiều, thời gian, giá vào và thoát, phí, kế hoạch, điểm, ghi chú và ảnh chụp. Có thể ghi nhiều lần thoát hoặc vào thêm.'],
        ['Combine trades groups scale-ins or partial exits into one position when your platform exports them as separate rows.', 'Gộp lệnh gom các lần vào thêm hoặc thoát từng phần thành một vị thế khi nền tảng xuất chúng thành nhiều dòng.'],
      ]);
      const row = body.createDiv({ cls: 'tvj-guide-actions' });
      button(row, 'Import trades', 'Nhập lệnh từ tệp', () => new ImportCsvModal(this.app, this.plugin).open(), true);
      button(row, 'Log a trade', 'Ghi một lệnh', () => new NewTradeModal(this.app, this.plugin).open());
      button(row, "Type a day's P&L", 'Nhập P&L một ngày', () => { const m = new NewTradeModal(this.app, this.plugin); m.f.pnlOnly = true; m.open(); });
      const n = this.plugin.getTrades().length;
      if (n) p(`${n} trade${n === 1 ? '' : 's'} in your journal so far.`, `Đã có ${n} lệnh trong nhật ký.`, 'tvj-pos');
    } else if (this.step === 4) {
      h('Move around the workspace', 'Di chuyển trong không gian làm việc');
      p('Every Vision screen has the same top navigation. Choose Lobby, Dashboard, Accounts, Journal, Gym, Lessons, Music, Trophies or Logic tree there. On a phone, swipe the top bar sideways to reach the rest.', 'Mọi màn hình Vision đều có thanh điều hướng phía trên giống nhau. Chọn Sảnh, Dashboard, Tài khoản, Nhật ký, Gym, Bài học, Nhạc, Cúp hoặc Sơ đồ tư duy tại đó. Trên điện thoại, vuốt thanh trên cùng sang ngang để xem các mục còn lại.');
      list([
        ['The Obsidian side panel keeps Reviews, Tools and Tu shortcuts nearby. Search trades and day notes from its search field.', 'Thanh bên Obsidian giữ các lối tắt Review, Công cụ và Tu. Tìm lệnh và ghi chú ngày bằng ô tìm kiếm.'],
        ['Use the account selector to focus a screen on one account or a group. Use the period and filter controls to narrow the numbers or trades you see.', 'Dùng bộ chọn tài khoản để xem riêng một tài khoản hoặc nhóm. Dùng bộ lọc thời gian và bộ lọc khác để thu hẹp số liệu hoặc lệnh đang xem.'],
        ['Layout arranges plugin panes side by side. The eye button hides P&L when you want to keep amounts out of view.', 'Bố cục sắp xếp các khung plugin cạnh nhau. Nút hình con mắt ẩn P&L khi bạn muốn che số tiền.'],
      ]);
      const row = actions();
      button(row, 'Try the Dashboard', 'Mở Dashboard', () => openView(VIEW_TYPE), true);
      button(row, 'Open Journal', 'Mở Nhật ký', () => openView(JOURNAL_VIEW_TYPE));
    } else if (this.step === 5) {
      h('Journal and daily reviews', 'Nhật ký và review ngày');
      p('The Journal is the working list for individual trades. Search by symbol or notes, then narrow the list with account, date, result and other filters. Switch between a compact list and a visual grid.', 'Nhật ký là nơi quản lý từng lệnh. Tìm theo mã hoặc ghi chú, rồi lọc theo tài khoản, ngày, kết quả và các tiêu chí khác. Chuyển giữa danh sách gọn và dạng lưới trực quan.');
      list([
        ['Open a trade to see its execution, chart images, thesis, notes and review. Add or replace screenshots and keep the chart drawing beside the trade note.', 'Mở một lệnh để xem khớp lệnh, ảnh biểu đồ, luận điểm, ghi chú và review. Thêm hoặc thay ảnh chụp; bản vẽ biểu đồ được lưu cạnh ghi chú lệnh.'],
        ['Open a calendar day to switch between Plan and Review. Write the plan before the session; record how it went and what to improve afterwards.', 'Mở một ngày trên lịch để chuyển giữa Kế hoạch và Review. Viết kế hoạch trước phiên; ghi lại kết quả và điều cần cải thiện sau phiên.'],
        ['Trade reviews use short prompts about process and decisions. The review queue shows trades that still need your attention.', 'Review lệnh dùng câu hỏi ngắn về quy trình và quyết định. Hàng chờ review cho biết lệnh nào còn cần bạn xem lại.'],
      ]);
      const row = actions();
      button(row, 'Open Journal', 'Mở Nhật ký', () => openView(JOURNAL_VIEW_TYPE), true);
      button(row, 'Review today', 'Review hôm nay', () => { this.close(); new DayReviewModal(this.app, this.plugin, isoDay(new Date()), this.plugin.todayScope()).open(); });
    } else if (this.step === 6) {
      h('Dashboard and accounts', 'Dashboard và tài khoản');
      p('The Dashboard summarizes results across the period and account scope you choose. Use it to spot patterns, then open the Journal or an account when you want the underlying detail.', 'Dashboard tổng hợp kết quả theo khoảng thời gian và phạm vi tài khoản bạn chọn. Dùng để nhận ra xu hướng, rồi mở Nhật ký hoặc một tài khoản để xem chi tiết.');
      list([
        ['The Dashboard brings together P&L, equity, calendar activity, streaks and performance breakdowns. Select a chart or figure to see its related trades where available.', 'Dashboard tập hợp P&L, vốn, hoạt động lịch, chuỗi ngày và phân tích hiệu suất. Chọn biểu đồ hoặc số liệu để xem các lệnh liên quan khi có.'],
        ['Accounts shows balances, challenge progress, daily and trailing limits, contract limits, payouts and costs. Challenge tracker compares progress and rules across accounts.', 'Tài khoản hiển thị số dư, tiến độ thử thách, giới hạn lỗ ngày và trailing, giới hạn hợp đồng, payout và chi phí. Theo dõi thử thách giúp so sánh tiến độ và luật giữa các tài khoản.'],
        ['Set starting balances and check firm rules against the firm’s own dashboard. Rules can change, so keep them current.', 'Nhập số dư ban đầu và đối chiếu luật quỹ với dashboard của quỹ. Luật có thể thay đổi nên hãy cập nhật thường xuyên.'],
      ]);
      const row = actions();
      button(row, 'Open Dashboard', 'Mở Dashboard', () => openView(VIEW_TYPE), true);
      button(row, 'Open Accounts', 'Mở Tài khoản', () => openView(ACCOUNTS_VIEW_TYPE));
    } else if (this.step === 7) {
      h('Cards and sharing', 'Thẻ và chia sẻ');
      p('Cards turn journal data into a focused image for saving or sharing. Each card has its own options for the period, account, fields and appearance.', 'Thẻ biến dữ liệu nhật ký thành hình ảnh gọn để lưu hoặc chia sẻ. Mỗi thẻ có tuỳ chọn riêng cho thời gian, tài khoản, nội dung và giao diện.');
      list([
        ['Review card summarizes a day or a longer period. Month card turns a month of activity into a calendar-style recap.', 'Thẻ review tổng kết một ngày hoặc khoảng thời gian dài hơn. Thẻ tháng biến hoạt động trong tháng thành bản tổng kết dạng lịch.'],
        ['Flex card lets you compose a custom set of stats and images. Profile card shares your profile and rank; Gym card recaps your training.', 'Thẻ Flex cho phép tự chọn số liệu và hình ảnh. Thẻ hồ sơ chia sẻ hồ sơ và rank; Thẻ Gym tổng kết việc tập luyện.'],
        ['A trade’s P&L card has Card and Chart layouts. Card uses a visual design (the Ticket, which places the trade on a price scale, is one of them), and Chart shows market prices around the trade. Choose what to show, then copy the image or save it to the vault.', 'Thẻ P&L của lệnh có hai dạng: Card và Chart. Card dùng thiết kế trực quan (Ticket, đặt lệnh trên thang giá, là một trong số đó), còn Chart hiển thị giá thị trường quanh lệnh. Chọn nội dung muốn hiện, rồi sao chép ảnh hoặc lưu vào vault.'],
        ['Customize changes which Lobby sections appear and in what order. Phone and desktop layouts can be arranged separately.', 'Tuỳ chỉnh thay đổi các mục trong Sảnh và thứ tự của chúng. Bố cục điện thoại và máy tính có thể sắp xếp riêng.'],
      ]);
      const row = actions();
      button(row, 'Open the Lobby', 'Mở Sảnh', () => openView(LOBBY_VIEW_TYPE), true);
      button(row, 'Open Month card', 'Mở Thẻ tháng', () => { this.close(); new MonthCardModal(this.app, this.plugin, 'all').open(); });
      button(row, 'Try Customize', 'Thử Tuỳ chỉnh', () => { this.close(); new LobbyLayoutModal(this.app, this.plugin).open(); });
    } else if (this.step === 8) {
      h('Practice and personal tools', 'Luyện tập và công cụ cá nhân');
      p('Trading is only one part of the workspace. These screens keep study, training and personal routines close to the journal.', 'Giao dịch chỉ là một phần của không gian làm việc. Các màn hình này gom việc học, tập luyện và thói quen cá nhân cạnh nhật ký.');
      list([
        ['Gym logs sessions, exercises, sets, reps, weight or distance. Presets speed up logging; its calendar, streaks and best lifts show your progress.', 'Gym ghi buổi tập, bài tập, hiệp, lần, mức tạ hoặc quãng đường. Mẫu tập giúp ghi nhanh; lịch, chuỗi ngày và mức nâng tốt nhất cho thấy tiến độ.'],
        ['Lessons tracks your study notes and progress. Logic tree turns a checklist or decision process into branches you can follow and refine.', 'Bài học theo dõi ghi chú và tiến độ học. Sơ đồ tư duy biến checklist hoặc quy trình quyết định thành nhánh để bạn làm theo và hoàn thiện.'],
        ['Trophies collects milestones and cards. Music has playback and playlists. Tu contains the optional Nhẫn and Mở hòm features.', 'Cúp lưu các cột mốc và thẻ. Nhạc có phát nhạc và danh sách phát. Tu gồm các tính năng tuỳ chọn Nhẫn và Mở hòm.'],
      ]);
      const row = actions();
      button(row, 'Open Gym', 'Mở Gym', () => openView(GYM_VIEW_TYPE), true);
      button(row, 'Open Lessons', 'Mở Bài học', () => openView(LESSONS_VIEW_TYPE));
      button(row, 'Open Logic tree', 'Mở Sơ đồ tư duy', () => openView(LOGIC_VIEW_TYPE));
      button(row, 'Open Trophies', 'Mở Cúp', () => openView(TROPHY_VIEW_TYPE));
    } else {
      h('Make it yours and keep exploring', 'Tuỳ chỉnh và tiếp tục khám phá');
      p('Use Theme and colours to choose the journal’s palette, accent, win/loss colours and background. Settings contains language, import, motion and other preferences. The ? icons beside newer controls explain what they do; tap them on a phone.', 'Dùng Giao diện và màu sắc để chọn bảng màu, màu nhấn, màu thắng/thua và hình nền. Cài đặt có ngôn ngữ, nhập dữ liệu, chuyển động và các tuỳ chọn khác. Chạm biểu tượng ? cạnh tuỳ chọn mới để xem giải thích trên điện thoại.');
      list([
        ['The command palette can reopen this guide at any time: search for “Show the welcome guide”.', 'Bạn có thể mở lại hướng dẫn bất cứ lúc nào bằng bảng lệnh: tìm “Mở hướng dẫn bắt đầu”.'],
        ['Use Import trades for a platform export, New trade for a single entry, and the Journal search when you need to find something later.', 'Dùng Nhập lệnh cho tệp xuất, Lệnh mới cho một lệnh riêng, và tìm kiếm trong Nhật ký khi cần tìm lại sau này.'],
        ['Your notes remain regular vault files. Back up the vault folder to preserve trades, reviews, charts, gym notes and settings.', 'Ghi chú vẫn là tệp bình thường trong vault. Sao lưu thư mục vault để giữ lệnh, review, biểu đồ, ghi chú Gym và cài đặt.'],
      ]);
      const row = actions();
      button(row, 'Open Theme and colours', 'Mở Giao diện và màu sắc', () => { this.close(); this.plugin.openStyle(); }, true);
      button(row, 'Open Settings', 'Mở Cài đặt', () => { this.close(); this.plugin.openSettings(); });
    }
    const nav = contentEl.createDiv({ cls: 'tvj-guide-nav' });
    if (this.step > 0) button(nav, 'Back', 'Quay lại', () => { this.step--; this.render(); });
    else button(nav, 'Skip the guide', 'Bỏ qua', () => this.close());
    nav.createDiv({ cls: 'tvj-guide-gap' });
    if (this.step < steps - 1) button(nav, 'Next', 'Tiếp', () => { this.step++; this.render(); }, true);
    else {
      button(nav, 'Finish and open Lobby', 'Hoàn tất và mở Sảnh', () => openView(LOBBY_VIEW_TYPE));
      // the tour lights each button on the real screens, one at a time
      button(nav, 'Show me around', 'Dẫn tôi xem', () => { this.close(); this.plugin.startTour(); }, true);
    }
  }
  onClose() {
    this.contentEl.empty();
    if (!this.plugin.settings.guideShown) { this.plugin.settings.guideShown = true; this.plugin.saveData(this.plugin.settings); }
  }
}

