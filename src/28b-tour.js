// ---------- the tour: the screen dimmed, one real button lit at a time, a note beside it ----------

/** Each step: the screen it is on, how to find the button there, and what to say (English, Vietnamese). */
const TOUR_STEPS = [
  { view: LOBBY_VIEW_TYPE, find: (r) => r.querySelector('.tvj-nav'), title: ['Every screen, one tap away', 'Mọi màn hình, một chạm'], text: ['These tabs sit at the top of every screen: Lobby, Dashboard, Accounts, Journal, Gym, Lessons, Music and more.', 'Các tab này nằm trên cùng mọi màn hình: Sảnh, Bảng điều khiển, Tài khoản, Nhật ký, Gym, Bài học, Nhạc và hơn nữa.'] },
  { view: LOBBY_VIEW_TYPE, find: (r) => r.querySelector('.tvj-lobby'), title: ['Your profile and rank', 'Hồ sơ và hạng của bạn'], text: ['Your rank comes from your last 100 trades: profit factor, consistency, risk and the rules you keep. Breaking your rules costs points.', 'Hạng tính từ 100 lệnh gần nhất: profit factor, độ ổn định, rủi ro và việc giữ luật. Phá luật bị trừ điểm.'] },
  { view: LOBBY_VIEW_TYPE, find: (r) => tourByText(r, 'button', ['Customize', 'Tuỳ chỉnh']), title: ['Arrange the lobby', 'Sắp xếp sảnh'], text: ['Drag the sections into your order, set each to half or full width, and hide what you don\'t need. The phone keeps its own layout.', 'Kéo các phần theo thứ tự bạn muốn, đặt nửa hoặc đầy chiều rộng, và ẩn phần không cần. Điện thoại có bố cục riêng.'] },
  { view: VIEW_TYPE, find: (r) => r.querySelector('.tvj-scope-pill'), title: ['Which accounts', 'Tài khoản nào'], text: ['Pick all accounts, a group or one account. Every number on the screen follows. In the list, Hide breached leaves blown accounts out.', 'Chọn tất cả, một nhóm hoặc một tài khoản. Mọi con số đều theo. Trong danh sách, Ẩn tài khoản vi phạm bỏ các tài khoản đã cháy.'] },
  { view: VIEW_TYPE, find: (r) => r.querySelector('.tvj-range button, .tvj-range .tvj-select-pill, .tvj-range select'), title: ['Which days', 'Những ngày nào'], text: ['All time, this week, this month, or dates you pick.', 'Toàn thời gian, tuần này, tháng này, hoặc khoảng ngày bạn chọn.'] },
  { view: VIEW_TYPE, find: (r) => r.querySelector('.tvj-nav-eye'), title: ['Hide P&L', 'Ẩn lãi/lỗ'], text: ['One tap blurs every amount of money on every screen, for screenshots and streams. Tap again to bring it back.', 'Một chạm làm mờ mọi số tiền trên mọi màn hình, khi chụp hoặc livestream. Chạm lần nữa để hiện lại.'] },
  { view: VIEW_TYPE, find: (r) => tourByText(r, 'button', ['New trade', 'Lệnh mới']), title: ['Log a trade', 'Ghi một lệnh'], text: ['Symbol, side, prices and size; Full adds the review: playbook, target, confluences, emotions and a grade. ⌘↵ saves.', 'Mã, chiều, giá và khối lượng; Đầy đủ thêm phần review: chiến lược, mục tiêu, hội tụ, cảm xúc và điểm. ⌘↵ để lưu.'] },
  { view: JOURNAL_VIEW_TYPE, find: (r) => r.querySelector('.tvj-filter-toggle'), title: ['Find any trade', 'Tìm bất kỳ lệnh nào'], text: ['Filter by symbol, side, result, setup, mistake, weekdays, time held, P&L or R.', 'Lọc theo mã, chiều, kết quả, setup, lỗi, ngày trong tuần, thời gian giữ, lãi/lỗ hoặc R.'] },
  { view: JOURNAL_VIEW_TYPE, find: (r) => tourByText(r, 'button', ['Review', 'Review']), title: ['Review your trades', 'Review các lệnh'], text: ['Four quick questions per trade. The number shows how many wait.', 'Bốn câu hỏi nhanh cho mỗi lệnh. Con số cho biết còn bao nhiêu lệnh chờ.'] },
  { view: JOURNAL_VIEW_TYPE, find: (r) => r.querySelector('.tvj-share-key'), title: ['Share', 'Chia sẻ'], text: ['The week\'s review card, the month card, or a package of your journal for a mentor. Each trade has its own card too (Card in its row).', 'Thẻ review tuần, thẻ tháng, hoặc gói nhật ký cho người hướng dẫn. Mỗi lệnh cũng có thẻ riêng (nút Thẻ ở dòng của nó).'] },
  { view: JOURNAL_VIEW_TYPE, find: (r) => r.querySelector('.tvj-journal-modes'), title: ['Plan, trade, review', 'Kế hoạch, giao dịch, review'], text: ['Daily is your day: the plan before the session, the trades as they land, the review after. Plan and Review are separate tabs.', 'Hằng ngày là ngày của bạn: kế hoạch trước phiên, các lệnh khi vào, review sau phiên. Kế hoạch và Review là hai tab riêng.'] },
  { view: ACCOUNTS_VIEW_TYPE, find: (r) => r.querySelector('.tvj-add-account'), title: ['Your prop accounts', 'Tài khoản quỹ của bạn'], text: ['Add an account by firm and plan: its rules come with it, and its card tracks the drawdown, the daily limit and the payout. Balance and status holds the rest.', 'Thêm tài khoản theo quỹ và gói: luật đi kèm, thẻ theo dõi drawdown, giới hạn ngày và payout. Số dư và trạng thái chứa phần còn lại.'] },
  { view: MUSIC_VIEW_TYPE, find: (r) => r.querySelector('.tvj-music-keys, .tvj-player'), title: ['Music while you trade', 'Nhạc khi giao dịch'], text: ['YouTube, SoundCloud, radio or your own files. It keeps playing on every screen, and the journal\'s edges glow on the beat.', 'YouTube, SoundCloud, radio hoặc tệp của bạn. Nhạc vẫn phát ở mọi màn hình, viền nhật ký sáng theo nhịp.'] },
  { view: LOBBY_VIEW_TYPE, find: (r) => tourByText(r, '.tvj-nav-item', ['Style', 'Giao diện']), title: ['Make it yours', 'Theo phong cách của bạn'], text: ['Themes, colours, fonts and corners. That\'s the tour: open it again any time with the "Take the tour" command.', 'Chủ đề, màu, phông chữ và góc. Hết tour: mở lại bất cứ lúc nào bằng lệnh "Take the tour".'] },
];

/** The first element under `root` matching `sel` whose text starts with one of `texts`. */
function tourByText(root, sel, texts) {
  return [...root.querySelectorAll(sel)].find((el) => texts.some((t) => el.textContent.trim().startsWith(t))) || null;
}

/** The tour itself: a dim layer with a hole over the step's button, and a note beside it (Back, Next, Skip). */
class JournalTour {
  constructor(plugin) {
    this.plugin = plugin;
    this.step = 0;
    this.say = (pair) => (LANG === 'vi' ? pair[1] : pair[0]);
  }
  async start() {
    this.layer = document.body.createDiv({ cls: 'tvj-tour' });
    this.hole = this.layer.createDiv({ cls: 'tvj-tour-hole' });
    this.note = this.layer.createDiv({ cls: 'tvj-tour-note', attr: { role: 'dialog', 'aria-live': 'polite' } });
    this.keys = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.end(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); this.go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(-1); }
    };
    this.place = () => this.position();
    window.addEventListener('keydown', this.keys, true);
    window.addEventListener('resize', this.place);
    await this.show();
  }
  async go(by) {
    const next = this.step + by;
    if (next >= TOUR_STEPS.length) { this.end(); return; }
    if (next < 0) return;
    this.step = next;
    await this.show();
  }
  /** Opens the step's screen and waits (a few seconds at most) for its button. */
  async show() {
    const s = TOUR_STEPS[this.step];
    const ws = this.plugin.app.workspace;
    if (!ws.getLeavesOfType(s.view).some((l) => l.view && l.view.contentEl && l.view.contentEl.isConnected && l.view.contentEl.offsetParent)) await this.plugin.openView(s.view);
    this.target = null;
    for (let i = 0; i < 30 && !this.target; i++) {
      const leaf = ws.getLeavesOfType(s.view).find((l) => l.view && l.view.contentEl && l.view.contentEl.offsetParent);
      const el = leaf ? s.find(leaf.view.contentEl) : null;
      if (el && el.getBoundingClientRect().width) this.target = el;
      else await new Promise((r) => window.setTimeout(r, 100));
    }
    if (this.target) this.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    this.draw();
    window.setTimeout(this.place, 250); // after the scroll
  }
  draw() {
    const s = TOUR_STEPS[this.step], n = this.note;
    n.empty();
    n.createDiv({ cls: 'tvj-tour-count', text: `${this.step + 1} / ${TOUR_STEPS.length}` });
    n.createDiv({ cls: 'tvj-tour-title', text: this.say(s.title) });
    n.createDiv({ cls: 'tvj-tour-text', text: this.say(s.text) });
    const keys = n.createDiv({ cls: 'tvj-tour-keys' });
    keys.createEl('button', { cls: 'tvj-tour-skip', text: this.say(['Skip the tour', 'Bỏ qua']) }).addEventListener('click', () => this.end());
    keys.createDiv({ cls: 'tvj-tour-gap' });
    if (this.step > 0) keys.createEl('button', { text: this.say(['Back', 'Quay lại']) }).addEventListener('click', () => this.go(-1));
    const last = this.step === TOUR_STEPS.length - 1;
    keys.createEl('button', { cls: 'mod-cta', text: this.say(last ? ['Done', 'Xong'] : ['Next', 'Tiếp']) }).addEventListener('click', () => this.go(1));
    this.position();
  }
  /** The hole over the button, the note under it (or over it, where there is no room below). */
  position() {
    if (!this.layer || !this.layer.isConnected) return;
    const pad = 6, vw = window.innerWidth, vh = window.innerHeight;
    const r = this.target ? this.target.getBoundingClientRect() : null;
    if (r && r.width) {
      Object.assign(this.hole.style, { display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    } else this.hole.style.display = 'none';
    const nw = Math.min(340, vw - 24), nh = this.note.offsetHeight || 160;
    let left = r ? Math.max(12, Math.min(vw - nw - 12, r.left + r.width / 2 - nw / 2)) : (vw - nw) / 2;
    let top = r ? r.bottom + 14 : (vh - nh) / 2;
    if (r && top + nh > vh - 12) top = Math.max(12, r.top - nh - 14);
    if (r && r.height > vh * 0.5) top = Math.max(12, Math.min(vh - nh - 12, r.top + 20)); // a big section: the note inside it
    Object.assign(this.note.style, { left: `${left}px`, top: `${top}px`, width: `${nw}px` });
    this.layer.toggleClass('is-open', !r || !r.width);
  }
  end() {
    window.removeEventListener('keydown', this.keys, true);
    window.removeEventListener('resize', this.place);
    const layer = this.layer;
    if (layer && isLiquid() && motionLevel() === 'full' && layer.animate) { // it fades out, not away
      layer.style.pointerEvents = 'none';
      layer.animate({ opacity: [1, 0] }, { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.then(() => layer.remove(), () => layer.remove());
    } else if (layer) layer.remove();
    this.layer = null;
    if (!this.plugin.settings.tourShown) { this.plugin.settings.tourShown = true; this.plugin.saveData(this.plugin.settings); }
  }
}
