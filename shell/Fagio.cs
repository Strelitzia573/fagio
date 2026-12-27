// Fagio 的窗口外壳：用 Windows 自带的 WebView2 显示本机界面，自己画红黄绿按钮，不带浏览器标题栏。
// 编译：shell/build.cmd。只加载 http://127.0.0.1:4317，别的链接交给默认浏览器。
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
  readonly WebView2 web = new WebView2(); readonly Label note = new Label(); string Place { get { return Path.Combine(Program.Data, "window.txt"); } }
  public Shell() {
    Text = "Fagio"; BackColor = Color.FromArgb(0xf3, 0xf3, 0xf1); MinimumSize = new Size(420, 420); StartPosition = FormStartPosition.Manual; try { Icon = new Icon(Path.Combine(Program.Root, "fagio.ico")); } catch { }
    var a = Screen.PrimaryScreen.WorkingArea; Bounds = new Rectangle(a.X + a.Width / 10, a.Y + a.Height / 14, Math.Min(1500, a.Width * 8 / 10), a.Height * 6 / 7);
    try { var s = File.ReadAllText(Place).Split(','); var r = new Rectangle(int.Parse(s[0]), int.Parse(s[1]), int.Parse(s[2]), int.Parse(s[3])); foreach (var c in Screen.AllScreens) if (Rectangle.Intersect(c.WorkingArea, r).Width > 200 && Rectangle.Intersect(c.WorkingArea, r).Height > 120) { Bounds = r; break; } if (s[4] == "1") WindowState = FormWindowState.Maximized; } catch { }
    note.Text = "正在打开…"; note.Dock = DockStyle.Fill; note.TextAlign = ContentAlignment.MiddleCenter; note.ForeColor = Color.FromArgb(0x6b, 0x6b, 0x74); note.Font = new Font("Microsoft YaHei UI", 11f);
    web.Dock = DockStyle.Fill; web.Visible = false; web.DefaultBackgroundColor = BackColor; Controls.Add(web); Controls.Add(note);
  }
  protected override async void OnLoad(EventArgs e) {
    base.OnLoad(e); var want = Bounds; if (Quiet != null) { ShowInTaskbar = false; want.Location = new Point(-9000, -9000); } SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0, 0x27); if (WindowState == FormWindowState.Normal) { Bounds = want; Settle(false); }
    try {
      var up = System.Threading.Tasks.Task.Run(() => Program.StartServer()); var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "web"), null); await web.EnsureCoreWebView2Async(env);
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
    else if (m == "top" && WindowState == FormWindowState.Normal) { ReleaseCapture(); SendMessage(Handle, 0xA1, (IntPtr)12, IntPtr.Zero); }
    else if (m.StartsWith("bg#") && m.Length == 9) { try { var k = ColorTranslator.FromHtml(m.Substring(2)); BackColor = k; web.DefaultBackgroundColor = k; int dark = k.GetBrightness() < 0.5 ? 1 : 0; DwmSetWindowAttribute(Handle, 20, ref dark, 4); } catch { } }
  }
  bool act = true; void Tell() { if (web.CoreWebView2 != null) try { web.CoreWebView2.PostWebMessageAsString((WindowState == FormWindowState.Maximized ? "max" : "normal") + (act ? " on" : " off")); } catch { } }
  protected override void OnActivated(EventArgs e) { base.OnActivated(e); act = true; Tell(); if (web.Visible) web.Focus(); }
  protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); act = false; Tell(); }
  protected override void OnResize(EventArgs e) { base.OnResize(e); Note(); Tell(); }
  protected override void OnMove(EventArgs e) { base.OnMove(e); Note(); }
  // 窗口库按“有标题栏”推算大小，这里扣掉那一条，否则放大再还原会变高
  protected override Size SizeFromClientSize(Size c) { var s = base.SizeFromClientSize(c); if (!IsHandleCreated) return s; uint d = GetDpiForWindow(Handle); return new Size(s.Width, s.Height - GetSystemMetricsForDpi(4, d) - GetSystemMetricsForDpi(33, d) - GetSystemMetricsForDpi(92, d)); }
  // 静默测试：窗口放在屏幕外，不抢焦点、不进任务栏
  static readonly string Quiet = Environment.GetEnvironmentVariable("FAGIO_QUIET");
  protected override bool ShowWithoutActivation { get { return Quiet != null; } }
  protected override CreateParams CreateParams { get { var c = base.CreateParams; if (Quiet != null) c.ExStyle |= 0x08000000 | 0x80; return c; } }
  protected override void OnFormClosing(FormClosingEventArgs e) { Save(); base.OnFormClosing(e); }
  // 最近一次正常大小时的真实位置。窗口库自己记的那份会多算一条标题栏，不用它
  Rectangle good; void Note() { if (IsHandleCreated && !IsIconic(Handle) && !IsZoomed(Handle)) good = Now(); }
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
    if (m.Msg == Program.Show) { if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); SetForegroundWindow(Handle); return; }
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
