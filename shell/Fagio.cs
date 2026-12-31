// Fagio 的窗口外壳：用 Windows 自带的 WebView2 显示本机界面，自己画红黄绿按钮，不带浏览器标题栏。
// 编译：shell/build.cmd。界面只加载 http://127.0.0.1:4317；网页和 PDF 这类文件放在右边单独的浏览器标签里（Pane），两边的登录和数据互不相通。
using System; using System.Diagnostics; using System.Drawing; using System.IO; using System.Net; using System.Runtime.InteropServices; using System.Threading; using System.Windows.Forms;
using Microsoft.Web.WebView2.Core; using Microsoft.Web.WebView2.WinForms;
[assembly: System.Reflection.AssemblyTitle("Fagio")] [assembly: System.Reflection.AssemblyProduct("Fagio")]

static class Program {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern int RegisterWindowMessage(string s);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  public static readonly string Exe = Path.GetDirectoryName(Application.ExecutablePath), Root = Path.GetDirectoryName(Exe);
  public static string Url = Environment.GetEnvironmentVariable("FAGIO_URL") ?? "http://127.0.0.1:4317/", Data = Environment.GetEnvironmentVariable("FAGIO_SHELL_DATA") ?? Path.Combine(Root, "data", "shell");
  public static readonly int Show = RegisterWindowMessage("FagioShow");
  [STAThread] static void Main() {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch { }
    bool first;
    using (new Mutex(true, "FagioShell" + Data.ToLowerInvariant().GetHashCode(), out first)) {
      if (!first) { PostMessage((IntPtr)0xffff, Show, IntPtr.Zero, IntPtr.Zero); return; }
      Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Directory.CreateDirectory(Data); Application.Run(new Shell());
    }
  }
  public static bool Alive() { try { var r = (HttpWebRequest)WebRequest.Create(Url + "icon.svg"); r.Proxy = null; r.Timeout = 1500; using (r.GetResponse()) return true; } catch { return false; } }
  /** 后台没开就悄悄开一个，不弹黑窗口。窗口关掉、手头没活之后它会自己退出。 */
  public static string StartServer() {
    if (Alive()) return null; string node = null;
    foreach (var d in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';')) try { var f = Path.Combine(d.Trim().Trim('"'), "node.exe"); if (File.Exists(f)) { node = f; break; } } catch { }
    if (node == null && File.Exists(@"C:\dev\tools\node-v22.22.3-win-x64\node.exe")) node = @"C:\dev\tools\node-v22.22.3-win-x64\node.exe"; if (node == null) return "没有找到 Node.js，请先安装 Node.js 22。";
    var p = new ProcessStartInfo(node, "--disable-warning=ExperimentalWarning server.mjs") { WorkingDirectory = Root, UseShellExecute = false, CreateNoWindow = true }; if (Environment.GetEnvironmentVariable("FAGIO_AUTOEXIT") == null) p.EnvironmentVariables["FAGIO_AUTOEXIT"] = "3"; Process.Start(p);
    for (int i = 0; i < 60; i++) { if (Alive()) return null; Thread.Sleep(400); } return "后台没能启动。可以双击项目里的 Switchboard.cmd，看看具体报什么错。";
  }
}

class Shell : Form {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool ReleaseCapture();
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern int GetSystemMetricsForDpi(int i, uint dpi);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int s);
  readonly WebView2 web = new WebView2(); readonly Label note = new Label(); NotifyIcon tray; bool quitting; string Place { get { return Path.Combine(Program.Data, "window.txt"); } }
  public Shell() {
    Text = "Fagio"; BackColor = Color.FromArgb(0xf3, 0xf3, 0xf1); MinimumSize = new Size(420, 420); StartPosition = FormStartPosition.Manual; try { Icon = new Icon(Path.Combine(Program.Root, "fagio.ico")); } catch { }
    var a = Screen.PrimaryScreen.WorkingArea; Bounds = new Rectangle(a.X + a.Width / 10, a.Y + a.Height / 14, Math.Min(1500, a.Width * 8 / 10), a.Height * 6 / 7);
    try { var s = File.ReadAllText(Place).Split(','); var r = new Rectangle(int.Parse(s[0]), int.Parse(s[1]), int.Parse(s[2]), int.Parse(s[3])); foreach (var c in Screen.AllScreens) if (Rectangle.Intersect(c.WorkingArea, r).Width > 200 && Rectangle.Intersect(c.WorkingArea, r).Height > 120) { Bounds = r; break; } if (s[4] == "1") WindowState = FormWindowState.Maximized; } catch { }
    note.Text = "正在打开…"; note.Dock = DockStyle.Fill; note.TextAlign = ContentAlignment.MiddleCenter; note.ForeColor = Color.FromArgb(0x6b, 0x6b, 0x74); note.Font = new Font("Microsoft YaHei UI", 11f);
    web.Dock = DockStyle.Fill; web.Visible = false; web.GotFocus += (o, x) => inPane = null; web.DefaultBackgroundColor = BackColor; Controls.Add(web); Controls.Add(note);
    if (Quiet == null) {
      var menu = new ContextMenuStrip();
      var open = new ToolStripMenuItem("显示 Fagio", null, (o, x) => Reveal()); open.Font = new Font(open.Font, FontStyle.Bold);
      menu.Items.Add(open); menu.Items.Add(new ToolStripSeparator()); menu.Items.Add("退出", null, (o, x) => Quit());
      tray = new NotifyIcon { Icon = Icon ?? SystemIcons.Application, Text = "Fagio", ContextMenuStrip = menu, Visible = true };
      tray.MouseClick += (o, x) => { if (x.Button == MouseButtons.Left) Reveal(); };
    }
  }
  void Reveal() { if (!Visible) Show(); if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); SetForegroundWindow(Handle); if (inPane != null) inPane.V.Focus(); else if (web.Visible) web.Focus(); }
  void Quit() { quitting = true; DropTray(); Close(); }
  void DropTray() { if (tray == null) return; tray.Visible = false; if (tray.ContextMenuStrip != null) try { tray.ContextMenuStrip.Dispose(); } catch { } tray.Dispose(); tray = null; }
  protected override async void OnLoad(EventArgs e) {
    base.OnLoad(e); var want = Bounds; if (Quiet != null) { ShowInTaskbar = false; want.Location = new Point(-9000, -9000); } SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0, 0x27); if (WindowState == FormWindowState.Normal) { Bounds = want; Settle(false); }
    try {
      var up = System.Threading.Tasks.Task.Run(() => Program.StartServer()); var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "web"), Quiet == null ? null : new CoreWebView2EnvironmentOptions("--remote-debugging-port=0")); await web.EnsureCoreWebView2Async(env);
      var c = web.CoreWebView2; c.Settings.IsNonClientRegionSupportEnabled = true; c.Settings.IsStatusBarEnabled = false; c.Settings.IsPasswordAutosaveEnabled = false; c.Settings.IsGeneralAutofillEnabled = false;
      c.PermissionRequested += (o, x) => { bool ok = x.Uri.StartsWith(Program.Url) && (x.PermissionKind == CoreWebView2PermissionKind.Microphone || x.PermissionKind == CoreWebView2PermissionKind.Notifications || x.PermissionKind == CoreWebView2PermissionKind.ClipboardRead); x.State = ok ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny; };
      c.NewWindowRequested += (o, x) => { x.Handled = true; Outside(x.Uri); }; c.NavigationStarting += (o, x) => { if (!x.Uri.StartsWith(Program.Url)) { x.Cancel = true; Outside(x.Uri); } };
      c.WebMessageReceived += (o, x) => { if (!x.Source.StartsWith(Program.Url)) return; string m; try { m = x.TryGetWebMessageAsString(); } catch { return; } Do(m); };
      c.NavigationCompleted += (o, x) => { web.Visible = true; note.Visible = false; Tell(); if (Quiet == null) web.Focus(); else File.WriteAllText(Quiet, "size=" + Size + " predicted=" + SizeFromClientSize(ClientSize) + " client=" + ClientSize); };
      var bad = await up; if (bad != null) { note.Text = bad; return; } c.Navigate(Program.Url);
    } catch (Exception x) { note.Text = "窗口没能打开：" + x.Message + "\n\n可以改用 Switchboard.cmd 打开。"; }
  }
  static void Outside(string u) { if (u.StartsWith("http://") || u.StartsWith("https://")) try { Process.Start(new ProcessStartInfo(u) { UseShellExecute = true }); } catch { } }
  void Do(string m) {
    if (m == "min") WindowState = FormWindowState.Minimized; else if (m == "max") WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized; else if (m == "close") Close();
    else if (m.StartsWith("web ")) Pane(m.Substring(4));
    else if (m.StartsWith("app ")) AppPane(m.Substring(4));
    else if (m == "top" && WindowState == FormWindowState.Normal) { ReleaseCapture(); SendMessage(Handle, 0xA1, (IntPtr)12, IntPtr.Zero); }
    else if (m.StartsWith("bg#") && m.Length == 9) { try { var k = ColorTranslator.FromHtml(m.Substring(2)); BackColor = k; web.DefaultBackgroundColor = k; int dark = k.GetBrightness() < 0.5 ? 1 : 0; DwmSetWindowAttribute(Handle, 20, ref dark, 4); } catch { } }
  }
  /* 右边的网页。每个标签一块 WebView2，共用一份登录和一个调试端口；界面告诉外壳放在哪、哪个在前面，外壳把网址、标题和进度告诉界面。
     资料夹和 Fagio 自己的分开，AI 通过后台的转接（lib/web.mjs）连进来，碰不到 Fagio 的窗口。标签全关掉，端口也就没了。 */
  sealed class Tab { public string Id, Want, Target = ""; public WebView2 V; public bool Ready; public CoreWebView2 C { get { return Ready ? V.CoreWebView2 : null; } } }
  readonly System.Collections.Generic.Dictionary<string, Tab> tabs = new System.Collections.Generic.Dictionary<string, Tab>(); System.Threading.Tasks.Task<CoreWebView2Environment> penv; Tab inPane; Rectangle spot; string front = "-", dev = "", lastDev = ""; uint lastPid; int born;
  string PaneData { get { return Path.Combine(Program.Data, "pane"); } }
  static string Q(string s) { var b = new System.Text.StringBuilder("\""); foreach (char c in s ?? "") if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append(' '); else b.Append(c); return b.Append('"').ToString(); }
  static string B(bool v) { return v ? "true" : "false"; }
  void Say(string json) { if (web.CoreWebView2 != null) try { web.CoreWebView2.PostWebMessageAsString("web " + json); } catch { } }
  /** 能打开的：网页，和本机磁盘上的文件。Fagio 自己的地址、网络共享（会把 Windows 登录带出去）都不行。 */
  static bool Web(string u) { Uri x; if (u == "about:blank") return true; if (!Uri.TryCreate(u, UriKind.Absolute, out x)) return false; if (x.Scheme == "file") return x.Host == "" && !x.IsUnc; return (x.Scheme == "http" || x.Scheme == "https") && !(x.IsLoopback && x.Port == new Uri(Program.Url).Port); }
  void Lay() { foreach (var t in tabs.Values) if (spot.Width > 0) { var r = t.Id == front ? spot : new Rectangle(-spot.Width - 9000, spot.Y, spot.Width, spot.Height); if (t.V.Bounds != r) t.V.Bounds = r; } }
  void State(Tab t, bool busy) { var c = t.C; if (c == null || !tabs.ContainsKey(t.Id)) return; Say("{\"id\":" + Q(t.Id) + ",\"on\":true,\"url\":" + Q(c.Source) + ",\"title\":" + Q(c.DocumentTitle) + ",\"back\":" + B(c.CanGoBack) + ",\"fwd\":" + B(c.CanGoForward) + ",\"busy\":" + B(busy) + ",\"dev\":" + Q(dev) + ",\"target\":" + Q(t.Target) + "}"); }
  void Shut(Tab t) { if (!tabs.Remove(t.Id)) return; if (inPane == t) inPane = null; t.Ready = false; Controls.Remove(t.V); try { t.V.Dispose(); } catch { } if (tabs.Count == 0) { penv = null; dev = ""; } Say("{\"id\":" + Q(t.Id) + ",\"on\":false}"); }
  void Pane(string m) {
    var a = m.Split(new[] { ' ' }, 3); string op = a[0], id = a.Length > 1 ? a[1] : "", v = a.Length > 2 ? a[2] : ""; Tab t; tabs.TryGetValue(id, out t); var c = t == null ? null : t.C;
    try {
      if (op == "open") { if (v == "") v = "about:blank"; if (!Web(v)) { Say("{\"id\":" + Q(id) + ",\"bad\":true}"); return; } if (t == null) Launch(id, v); else if (c == null) t.Want = v; else c.Navigate(v); }
      else if (op == "at") { var n = id.Split(','); spot = new Rectangle(int.Parse(n[0]), int.Parse(n[1]), Math.Max(1, int.Parse(n[2])), Math.Max(1, int.Parse(n[3]))); front = v == "" ? "-" : v; Lay(); }
      else if (op == "close") { if (t != null) Shut(t); } else if (op == "closeall") { foreach (var x in new System.Collections.Generic.List<Tab>(tabs.Values)) Shut(x); }
      else if (op == "clear") { foreach (var x in tabs.Values) if (x.C != null) { Wipe(x.C); break; } } else if (c == null) return;
      else if (op == "back") c.GoBack(); else if (op == "fwd") c.GoForward(); else if (op == "reload") c.Reload(); else if (op == "stop") c.Stop(); else if (op == "focus") t.V.Focus(); else if (op == "out") Outside(c.Source);
    } catch { }
  }
  async void Wipe(CoreWebView2 c) { try { await c.Profile.ClearBrowsingDataAsync(); foreach (var x in tabs.Values) if (x.C != null) x.C.Reload(); Say("{\"wiped\":true}"); } catch { } }
  async void Launch(string id, string url) { var t = new Tab { Id = id, Want = url }; if (await Make(t)) try { t.C.Navigate(t.Want); } catch { } }
  async System.Threading.Tasks.Task<bool> Make(Tab t) {
    var p = t.V = new WebView2(); tabs[t.Id] = t; p.DefaultBackgroundColor = Color.White; p.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Right; p.TabStop = false; Lay(); Controls.Add(p); p.BringToFront();
    p.GotFocus += (o, x) => { inPane = t; if (Quiet != null) File.AppendAllText(Quiet, "\npane-focus"); };
    // 焦点在网页里时，管标签的几个快捷键照样有用
    p.KeyDown += (o, x) => { if (!x.Control || x.Alt) return; var k = x.KeyCode; if (k == Keys.J || k == Keys.W || k == Keys.T || k == Keys.L || k == Keys.Tab) { x.Handled = true; Say("{\"key\":\"" + k.ToString().ToLowerInvariant() + "\",\"shift\":" + B(x.Shift) + "}"); if (k == Keys.J || k == Keys.T || k == Keys.L) web.Focus(); } };
    try {
      if (penv == null) penv = CoreWebView2Environment.CreateAsync(null, PaneData, new CoreWebView2EnvironmentOptions("--remote-debugging-port=0 --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding"));
      await p.EnsureCoreWebView2Async(await penv); if (!tabs.ContainsKey(t.Id)) return false; t.Ready = true; var c = p.CoreWebView2; c.Settings.IsPasswordAutosaveEnabled = false;
      c.NavigationStarting += (o, x) => { if (!Web(x.Uri)) x.Cancel = true; else State(t, true); }; c.FrameNavigationStarting += (o, x) => { if ((x.Uri.StartsWith("http") || x.Uri.StartsWith("file")) && !Web(x.Uri)) x.Cancel = true; };
      c.NavigationCompleted += (o, x) => State(t, false); c.SourceChanged += (o, x) => State(t, false); c.DocumentTitleChanged += (o, x) => State(t, false); c.HistoryChanged += (o, x) => State(t, false); c.FaviconChanged += (o, x) => Mark(t);
      c.NewWindowRequested += (o, x) => { if (Quiet == null && x.IsUserInitiated && x.WindowFeatures.HasSize) return; x.Handled = true; if (x.Uri == "" || x.Uri == "about:blank") Child(t, x, x.GetDeferral()); else if (Web(x.Uri)) Launch(Birth(t, x.Uri), x.Uri); };      // 登录用的小弹窗照常弹，其余开成新标签
      c.ProcessFailed += (o, x) => { if (x.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) BeginInvoke((Action)(() => Shut(t))); }; c.WindowCloseRequested += (o, x) => BeginInvoke((Action)(() => Shut(t)));
      if (dev == "") { // 刚关又开时，旧的浏览器进程可能还在，端口没变
        uint pid = c.BrowserProcessId; if (pid == lastPid) dev = lastDev; else { var f = Path.Combine(PaneData, "EBWebView", "DevToolsActivePort"); DateTime from; try { from = Process.GetProcessById((int)pid).StartTime.AddSeconds(-1); } catch { from = DateTime.Now.AddSeconds(-5); }
          for (int i = 0; i < 40 && dev == ""; i++) { try { if (File.GetLastWriteTime(f) >= from) { var l = File.ReadAllLines(f); if (l.Length > 1) dev = l[0].Trim() + l[1].Trim(); } } catch { } if (dev == "") await System.Threading.Tasks.Task.Delay(100); } lastPid = pid; lastDev = dev; }
      }
      try { var g = System.Text.RegularExpressions.Regex.Match(await c.CallDevToolsProtocolMethodAsync("Target.getTargetInfo", "{}"), "\"targetId\":\"(\\w+)\""); t.Target = g.Groups[1].Value; } catch { }
      if (!tabs.ContainsKey(t.Id)) return false; State(t, false); return true;
    } catch (Exception x) { Shut(t); Say("{\"id\":" + Q(t.Id) + ",\"fail\":" + Q(x.Message) + "}"); return false; }
  }
  string Birth(Tab by, string url) { var id = "n" + ++born + "-" + DateTime.Now.Ticks % 1000000; Say("{\"id\":" + Q(id) + ",\"born\":" + Q(by.Id) + ",\"url\":" + Q(url) + "}"); return id; }
  // 网页先开空窗口、再往里写内容的，要把窗口真正交给它。带地址的直接在新标签里打开，否则 AI 的工具认不出来
  async void Child(Tab by, CoreWebView2NewWindowRequestedEventArgs x, CoreWebView2Deferral d) { var t = new Tab { Id = Birth(by, "") }; try { if (await Make(t)) x.NewWindow = t.C; } catch { } finally { d.Complete(); } }
  async void Mark(Tab t) { try { using (var s = await t.C.GetFaviconAsync(CoreWebView2FaviconImageFormat.Png)) using (var b = new MemoryStream()) { if (s != null) s.CopyTo(b); Say("{\"id\":" + Q(t.Id) + ",\"icon\":" + Q(b.Length > 0 && b.Length < 60000 ? "data:image/png;base64," + Convert.ToBase64String(b.ToArray()) : "") + "}"); } } catch { } }
  /* 内置网页应用（如 Dot / Gemini）：独立 WebView2 资料夹（无调试端口），与右侧 AI 浏览器完全隔离，切走只移出屏幕不销毁。 */
  readonly System.Collections.Generic.Dictionary<string, Tab> apps = new System.Collections.Generic.Dictionary<string, Tab>(); System.Threading.Tasks.Task<CoreWebView2Environment> aenv; Rectangle aspot; string afront = "-";
  string AppData { get { return Path.Combine(Program.Data, "apps"); } }
  void SayApp(string json) { if (web.CoreWebView2 != null) try { web.CoreWebView2.PostWebMessageAsString("app " + json); } catch { } }
  void LayApp() { foreach (var t in apps.Values) if (aspot.Width > 0) { var r = t.Id == afront ? aspot : new Rectangle(-aspot.Width - 9000, aspot.Y, aspot.Width, aspot.Height); if (t.V.Bounds != r) t.V.Bounds = r; } }
  void AppState(Tab t, bool busy) { var c = t.C; if (c == null || !apps.ContainsKey(t.Id)) return; SayApp("{\"id\":" + Q(t.Id) + ",\"on\":true,\"url\":" + Q(c.Source) + ",\"title\":" + Q(c.DocumentTitle) + ",\"back\":" + B(c.CanGoBack) + ",\"fwd\":" + B(c.CanGoForward) + ",\"busy\":" + B(busy) + "}"); }
  void ShutApp(Tab t) { if (!apps.Remove(t.Id)) return; if (inPane == t) inPane = null; t.Ready = false; Controls.Remove(t.V); try { t.V.Dispose(); } catch { } if (apps.Count == 0) aenv = null; SayApp("{\"id\":" + Q(t.Id) + ",\"on\":false}"); }
  static bool AppUrl(string u) { Uri x; return Uri.TryCreate(u, UriKind.Absolute, out x) && (x.Scheme == "https" || x.Scheme == "http") && !(x.IsLoopback && x.Port == new Uri(Program.Url).Port); }
  void AppPane(string m) {
    var a = m.Split(new[] { ' ' }, 3); string op = a[0], id = a.Length > 1 ? a[1] : "", v = a.Length > 2 ? a[2] : ""; Tab t; apps.TryGetValue(id, out t); var c = t == null ? null : t.C;
    try {
      if (op == "open") { if (!AppUrl(v)) return; if (t == null) LaunchApp(id, v); else if (c == null) t.Want = v; else if (v != "" && (c.Source == "" || c.Source == "about:blank")) c.Navigate(v); }
      else if (op == "home") { if (!AppUrl(v)) return; if (t == null) LaunchApp(id, v); else if (c != null) c.Navigate(v); else t.Want = v; }
      else if (op == "at") { var n = id.Split(','); aspot = new Rectangle(int.Parse(n[0]), int.Parse(n[1]), Math.Max(1, int.Parse(n[2])), Math.Max(1, int.Parse(n[3]))); afront = v == "" ? "-" : v; LayApp(); }
      else if (op == "close") { if (t != null) ShutApp(t); } else if (op == "closeall") { foreach (var x in new System.Collections.Generic.List<Tab>(apps.Values)) ShutApp(x); }
      else if (op == "clear") { WipeApp(); } else if (c == null) return;
      else if (op == "back") c.GoBack(); else if (op == "fwd") c.GoForward(); else if (op == "reload") c.Reload(); else if (op == "stop") c.Stop(); else if (op == "focus") t.V.Focus(); else if (op == "out") Outside(c.Source);
    } catch { }
  }
  async void WipeApp() {
    try {
      CoreWebView2 c = null; foreach (var x in apps.Values) if (x.C != null) { c = x.C; break; }
      if (c != null) { await c.Profile.ClearBrowsingDataAsync(); foreach (var x in apps.Values) if (x.C != null) x.C.Reload(); }
      SayApp("{\"wiped\":true}");
    } catch { }
  }
  async void LaunchApp(string id, string url) {
    var t = new Tab { Id = id, Want = url }; var p = t.V = new WebView2(); apps[id] = t; p.DefaultBackgroundColor = BackColor; p.Anchor = AnchorStyles.Top | AnchorStyles.Left; p.TabStop = false; LayApp(); Controls.Add(p); p.BringToFront();
    p.GotFocus += (o, x) => { inPane = t; };
    p.KeyDown += (o, x) => { if (x.Control && !x.Alt && !x.Shift && x.KeyCode == Keys.B) { x.Handled = true; SayApp("{\"key\":\"b\"}"); web.Focus(); } };
    try {
      if (aenv == null) aenv = CoreWebView2Environment.CreateAsync(null, AppData, new CoreWebView2EnvironmentOptions("--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding"));
      await p.EnsureCoreWebView2Async(await aenv); if (!apps.ContainsKey(id)) return; t.Ready = true; var c = p.CoreWebView2;
      c.Settings.IsStatusBarEnabled = false;
      c.PermissionRequested += (o, x) => { bool ok = x.PermissionKind == CoreWebView2PermissionKind.Microphone || x.PermissionKind == CoreWebView2PermissionKind.Notifications || x.PermissionKind == CoreWebView2PermissionKind.ClipboardRead; x.State = ok ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Default; };
      c.NavigationStarting += (o, x) => { if (!AppUrl(x.Uri)) x.Cancel = true; else AppState(t, true); };
      c.NavigationCompleted += (o, x) => AppState(t, false); c.SourceChanged += (o, x) => AppState(t, false); c.DocumentTitleChanged += (o, x) => AppState(t, false); c.HistoryChanged += (o, x) => AppState(t, false);
      c.NewWindowRequested += (o, x) => {
        if (Quiet == null && x.IsUserInitiated && x.WindowFeatures.HasSize) return;
        x.Handled = true;
        if (AppUrl(x.Uri)) {
          Uri cur, next;
          if (Uri.TryCreate(c.Source, UriKind.Absolute, out cur) && Uri.TryCreate(x.Uri, UriKind.Absolute, out next) && (next.Host == cur.Host || next.Host.EndsWith(".google.com") || next.Host.EndsWith(".openai.com") || next.Host.EndsWith(".chatgpt.com"))) c.Navigate(x.Uri);
          else Outside(x.Uri);
        }
      };
      c.ProcessFailed += (o, x) => { if (x.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) BeginInvoke((Action)(() => ShutApp(t))); };
      c.Navigate(t.Want); AppState(t, true);
    } catch (Exception x) { ShutApp(t); SayApp("{\"id\":" + Q(id) + ",\"fail\":" + Q(x.Message) + "}"); }
  }
  bool act = true; void Tell() { if (web.CoreWebView2 != null) try { web.CoreWebView2.PostWebMessageAsString((WindowState == FormWindowState.Maximized ? "max" : "normal") + (act ? " on" : " off") + " tabs apps"); } catch { } }
  protected override void OnActivated(EventArgs e) { base.OnActivated(e); act = true; Tell(); if (inPane != null) inPane.V.Focus(); else if (web.Visible) web.Focus(); }
  protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); act = false; Tell(); }
  protected override void OnResize(EventArgs e) { base.OnResize(e); Note(); Tell(); }
  protected override void OnMove(EventArgs e) { base.OnMove(e); Note(); }
  // 窗口库按“有标题栏”推算大小，这里扣掉那一条，否则放大再还原会变高
  protected override Size SizeFromClientSize(Size c) { var s = base.SizeFromClientSize(c); if (!IsHandleCreated) return s; uint d = GetDpiForWindow(Handle); return new Size(s.Width, s.Height - GetSystemMetricsForDpi(4, d) - GetSystemMetricsForDpi(33, d) - GetSystemMetricsForDpi(92, d)); }
  // 静默测试：窗口放在屏幕外，不抢焦点、不进任务栏
  static readonly string Quiet = Environment.GetEnvironmentVariable("FAGIO_QUIET");
  protected override bool ShowWithoutActivation { get { return Quiet != null; } }
  protected override CreateParams CreateParams { get { var c = base.CreateParams; if (Quiet != null) c.ExStyle |= 0x08000000 | 0x80; return c; } }
  protected override void OnFormClosing(FormClosingEventArgs e) { Save(); if (!quitting && Quiet == null && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); return; } DropTray(); base.OnFormClosing(e); }
  protected override void OnFormClosed(FormClosedEventArgs e) { DropTray(); base.OnFormClosed(e); }
  // 最近一次正常大小时的真实位置。窗口库自己记的那份会多算一条标题栏，不用它
  Rectangle good; void Note() { if (IsHandleCreated && Visible && !IsIconic(Handle) && !IsZoomed(Handle)) good = Now(); }
  Rectangle Now() { RECT r; GetWindowRect(Handle, out r); return Rectangle.FromLTRB(r.L, r.T, r.R, r.B); }
  void Save() { var r = good; if (r.Width < 200) return; try { File.WriteAllText(Place, r.X + "," + r.Y + "," + r.Width + "," + r.Height + "," + (IsZoomed(Handle) ? 1 : 0)); } catch { } }
  /** 底边不伸到任务栏下面。下边有一圈看不见的边框，允许它压过去。shrink：拉高时缩回来，否则整体上移。 */
  Rectangle Fit(Rectangle r, bool shrink) {
    var a = Screen.FromRectangle(r).WorkingArea; uint d = GetDpiForWindow(Handle); int end = a.Bottom + GetSystemMetricsForDpi(33, d) + GetSystemMetricsForDpi(92, d); if (r.Bottom <= end) return r;
    if (!shrink || end - r.Y < MinimumSize.Height) r.Y = Math.Max(a.Y, end - r.Height); r.Height = Math.Min(r.Height, end - r.Y); return r;
  }
  void Settle(bool shrink) { if (IsIconic(Handle) || IsZoomed(Handle)) return; var n = Now(); var f = Fit(n, shrink); if (f != n) SetWindowPos(Handle, IntPtr.Zero, f.X, f.Y, f.Width, f.Height, 0x14); }
  bool dragging, restoring, away; Rectangle from;
  protected override void WndProc(ref Message m) {
    if (m.Msg == Program.Show) { Reveal(); return; }
    if (m.Msg == 0x83 && m.WParam != IntPtr.Zero) {      // 去掉标题栏，但保留系统的阴影、圆角、贴边分屏和左右下三边的拉伸
      var a = (RECT)Marshal.PtrToStructure(m.LParam, typeof(RECT)); int top = a.T; base.WndProc(ref m); var b = (RECT)Marshal.PtrToStructure(m.LParam, typeof(RECT));
      uint d = GetDpiForWindow(Handle); b.T = WindowState == FormWindowState.Maximized || IsZoomed(Handle) ? top + GetSystemMetricsForDpi(33, d) + GetSystemMetricsForDpi(92, d) : top; Marshal.StructureToPtr(b, m.LParam, false); m.Result = IntPtr.Zero; return;
    }
    if (m.Msg == 0x46) {
      var p = (POS)Marshal.PtrToStructure(m.LParam, typeof(POS)); bool size = (p.F & 1) == 0, move = (p.F & 2) == 0;
      if (restoring) { p.F |= 3; Marshal.StructureToPtr(p, m.LParam, false); }      // 系统已经还原到对的大小，不让窗口库再改一次
      else if (!dragging && (size || move) && !IsIconic(Handle) && !IsZoomed(Handle)) {
        var n = Now(); var w = new Rectangle(move ? p.X : n.X, move ? p.Y : n.Y, size ? p.W : n.Width, size ? p.H : n.Height); var f = Fit(w, false);
        if (f != w) { p.X = f.X; p.Y = f.Y; p.W = f.Width; p.H = f.Height; p.F &= ~3u; Marshal.StructureToPtr(p, m.LParam, false); }
      }
    }
    if (m.Msg == 0x47) { bool gone = IsIconic(Handle) || IsZoomed(Handle), was = restoring; restoring = was || away && !gone; away = gone; try { base.WndProc(ref m); } finally { restoring = was; } return; }
    if (m.Msg == 0x231) { dragging = true; from = Now(); }
    if (m.Msg == 0x232) { base.WndProc(ref m); dragging = false; Settle(Now().Height != from.Height); Save(); return; }
    base.WndProc(ref m);
    if (m.Msg == 0x7E || m.Msg == 0x1A && (int)m.WParam == 0x2F) Settle(false);
  }
  [StructLayout(LayoutKind.Sequential)] struct POS { public IntPtr Me, After; public int X, Y, W, H; public uint F; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
}
