// 操作电脑的小工具：一个标准 MCP 服务（stdin/stdout），三家都能接。只用 Windows 自带的接口，不联网、不留记录。
// 硬规矩：用户正在动鼠标键盘、或全屏游戏开着时不抢；不碰 AI 软件自己的窗口（免得它替用户批权限）。
// 编译：tools/build.cmd
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Web.Script.Serialization; using System.Windows.Forms;
using Obj = System.Collections.Generic.Dictionary<string, object>;

static class Desk {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MI { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KI { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct U { [FieldOffset(0)] public MI mi; [FieldOffset(0)] public KI ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public U u; }
  [StructLayout(LayoutKind.Sequential)] struct LII { public uint size, time; }
  delegate bool CB(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII i);
  [DllImport("user32.dll")] static extern bool EnumWindows(CB c, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] static extern short VkKeyScan(char c);
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);

  static readonly JavaScriptSerializer J = new JavaScriptSerializer { MaxJsonLength = 64 << 20 };
  static readonly string[] Off = { "fagio", "claude", "chatgpt", "codex", "antigravity", "credentialuibroker", "consent", "logonui", "lockapp", "1password", "bitwarden", "keepassxc" };
  static uint ours; static double scale = 1; static Point origin; static IntPtr shot;

  static string Title(IntPtr h) { var s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }
  static string Proc(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); try { return Process.GetProcessById((int)p).ProcessName; } catch { return ""; } }
  static List<IntPtr> Wins() { var l = new List<IntPtr>(); EnumWindows((h, x) => { int c; if (IsWindowVisible(h) && Title(h).Length > 0 && !(DwmGetWindowAttribute(h, 14, out c, 4) == 0 && c != 0)) l.Add(h); return true; }, IntPtr.Zero); return l; }
  static IntPtr Find(string q) { var w = Wins(); foreach (var h in w) if (Title(h).Equals(q, StringComparison.OrdinalIgnoreCase)) return h; foreach (var h in w) if (Title(h).IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0 || Proc(h).Equals(q, StringComparison.OrdinalIgnoreCase)) return h; throw new Exception("没有找到窗口“" + q + "”，先用 windows 看看开着哪些"); }
  static uint LastInput() { var i = new LII { size = 8 }; GetLastInputInfo(ref i); return i.time; }
  /** 动手前的检查。 */
  static void Guard(IntPtr target) {
    int st; SHQueryUserNotificationState(out st); if (st == 2 || st == 3 || st == 4) throw new Exception("用户正在全屏（可能在打游戏或看视频），现在不能操作。请停下来告诉用户，等他说可以再继续，不要反复重试");
    for (int i = 0; ; i++) { uint t = LastInput(); if (unchecked((int)(t - ours)) <= 60 && ours != 0 || unchecked((uint)Environment.TickCount - t) > 2500) break; if (i >= 32) throw new Exception("用户正在用鼠标键盘，不和他抢。请先停下来说明情况，等他说可以再继续"); Thread.Sleep(250); }
    var n = Proc(target).ToLowerInvariant(); if (Off.Contains(n)) throw new Exception("不能操作“" + Title(target) + "”：AI 软件、密码管理器和系统授权窗口只能由用户自己点");
  }
  static void Send(params INPUT[] a) { if (SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))) != a.Length) throw new Exception("系统拒绝了这次操作（目标窗口可能是以管理员身份运行的）"); Thread.Sleep(15); ours = LastInput(); }
  static INPUT M(uint f, int dx = 0, int dy = 0, int data = 0) { return new INPUT { type = 0, u = new U { mi = new MI { dx = dx, dy = dy, data = unchecked((uint)data), flags = f } } }; }
  static INPUT Key(ushort vk, bool up) { bool ext = vk >= 0x21 && vk <= 0x2E || vk == 0x5B; return new INPUT { type = 1, u = new U { ki = new KI { vk = vk, flags = (up ? 2u : 0) | (ext ? 1u : 0) } } }; }
  static void MoveTo(Point p) { var v = SystemInformation.VirtualScreen; Send(M(0x8000 | 0x4000 | 1, (int)Math.Round((p.X - v.X) * 65535.0 / (v.Width - 1)), (int)Math.Round((p.Y - v.Y) * 65535.0 / (v.Height - 1)))); Thread.Sleep(40); }
  static Point At(Obj a, string x, string y) { if (!a.ContainsKey(x) || !a.ContainsKey(y)) throw new Exception("缺少坐标"); return new Point(origin.X + (int)Math.Round(Convert.ToDouble(a[x]) / scale), origin.Y + (int)Math.Round(Convert.ToDouble(a[y]) / scale)); }
  static void Front(IntPtr h) { if (GetForegroundWindow() == h) return; if (IsIconic(h)) ShowWindow(h, 9); Send(Key(0x12, false), Key(0x12, true)); SetForegroundWindow(h); Thread.Sleep(250); }
  static IntPtr Under(Point p) { return GetAncestor(WindowFromPoint(p), 2); }
  static Point Aim(Obj a, string x = "x", string y = "y") { var p = At(a, x, y); if (shot != IntPtr.Zero) { Guard(shot); if (Under(p) != shot) Front(shot); } Guard(Under(p)); return p; }

  static object Shot(Obj a) {
    Bitmap b; IntPtr h = IntPtr.Zero; Point o; if (a.ContainsKey("window") && (a["window"] + "") != "") {
      h = Find(a["window"] + ""); if (IsIconic(h)) throw new Exception("这个窗口最小化了，先用 focus 打开它"); RECT r; GetWindowRect(h, out r); o = new Point(r.L, r.T); b = new Bitmap(Math.Max(1, r.R - r.L), Math.Max(1, r.B - r.T)); using (var g = Graphics.FromImage(b)) { var d = g.GetHdc(); PrintWindow(h, d, 2); g.ReleaseHdc(d); }
    } else { var v = SystemInformation.VirtualScreen; o = v.Location; b = new Bitmap(v.Width, v.Height); using (var g = Graphics.FromImage(b)) g.CopyFromScreen(v.Location, Point.Empty, v.Size); }
    double k = Math.Min(1, 1440.0 / Math.Max(b.Width, b.Height)); using (b) using (var c = new Bitmap(Math.Max(1, (int)(b.Width * k)), Math.Max(1, (int)(b.Height * k)))) { using (var g = Graphics.FromImage(c)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.DrawImage(b, 0, 0, c.Width, c.Height); }
      scale = k; origin = o; shot = h; using (var m = new MemoryStream()) { var q = new EncoderParameters(1); q.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 82L); c.Save(m, ImageCodecInfo.GetImageEncoders().First(x => x.MimeType == "image/jpeg"), q);
        return new object[] { new Obj { { "type", "image" }, { "data", Convert.ToBase64String(m.ToArray()) }, { "mimeType", "image/jpeg" } }, T("截图 " + c.Width + "x" + c.Height + "。之后的坐标都按这张图的像素来。") }; } }
  }
  static readonly Dictionary<string, ushort> Names = new Dictionary<string, ushort> { { "ctrl", 0x11 }, { "control", 0x11 }, { "shift", 0x10 }, { "alt", 0x12 }, { "win", 0x5B }, { "enter", 0x0D }, { "return", 0x0D }, { "esc", 0x1B }, { "escape", 0x1B }, { "tab", 9 }, { "space", 0x20 }, { "backspace", 8 }, { "delete", 0x2E }, { "insert", 0x2D }, { "home", 0x24 }, { "end", 0x23 }, { "pageup", 0x21 }, { "pagedown", 0x22 }, { "left", 0x25 }, { "up", 0x26 }, { "right", 0x27 }, { "down", 0x28 } };
  static ushort Vk(string s) { s = s.Trim().ToLowerInvariant(); ushort v; int f; if (Names.TryGetValue(s, out v)) return v; if (s.Length > 1 && s[0] == 'f' && int.TryParse(s.Substring(1), out f) && f >= 1 && f <= 24) return (ushort)(0x6F + f); if (s.Length == 1) { var k = VkKeyScan(s[0]); if (k != -1) return (ushort)(k & 0xff); } throw new Exception("不认识的按键：" + s); }
  static Obj T(string s) { return new Obj { { "type", "text" }, { "text", s } }; }
  static object One(string s) { return new object[] { T(s) }; }

  static object Call(string n, Obj a) {
    switch (n) {
      case "windows": { var f = GetForegroundWindow(); return One(string.Join("\n", Wins().Select(h => (h == f ? "* " : "- ") + Title(h) + "  [" + Proc(h) + "]" + (IsIconic(h) ? " 最小化" : ""))) + "\n（* 是当前窗口）"); }
      case "screenshot": return Shot(a);
      case "focus": { var h = Find(a["window"] + ""); Guard(h); Front(h); return One("已切到：" + Title(GetForegroundWindow())); }
      case "click": { var p = Aim(a); MoveTo(p); string b = a.ContainsKey("button") ? a["button"] + "" : "left"; uint d = b == "right" ? 8u : b == "middle" ? 0x20u : 2u; int c = a.ContainsKey("count") ? Math.Max(1, Math.Min(3, Convert.ToInt32(a["count"]))) : 1; for (int i = 0; i < c; i++) { Send(M(d), M(d * 2)); Thread.Sleep(40); } return One("已点击"); }
      case "drag": { var p = Aim(a); var q = At(a, "to_x", "to_y"); Guard(Under(q)); MoveTo(p); Send(M(2)); try { for (int i = 1; i <= 12; i++) MoveTo(new Point(p.X + (q.X - p.X) * i / 12, p.Y + (q.Y - p.Y) * i / 12)); } finally { Send(M(4)); } return One("已拖动"); }
      case "scroll": { var p = Aim(a); MoveTo(p); int k = Math.Max(-30, Math.Min(30, Convert.ToInt32(a["amount"]))); Send(M(0x800, 0, 0, -k * 120)); return One("已滚动"); }
      case "type": { Guard(GetForegroundWindow()); foreach (char c in (a["text"] + "").Replace("\r\n", "\n")) { if (c == '\n') Send(Key(0x0D, false), Key(0x0D, true)); else Send(new INPUT { type = 1, u = new U { ki = new KI { scan = c, flags = 4 } } }, new INPUT { type = 1, u = new U { ki = new KI { scan = c, flags = 6 } } }); } return One("已输入"); }
      case "key": { Guard(GetForegroundWindow()); foreach (var one in (a["keys"] + "").Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) { var k = one.Split('+').Select(Vk).ToArray(); Send(k.Select(v => Key(v, false)).Concat(k.Reverse().Select(v => Key(v, true))).ToArray()); Thread.Sleep(40); } return One("已按下"); }
      case "wait": Thread.Sleep((int)(Math.Max(0, Math.Min(20, Convert.ToDouble(a["seconds"]))) * 1000)); return One("好");
    }
    throw new Exception("没有这个工具");
  }
  static Obj P(string t, string d) { return new Obj { { "type", t }, { "description", d } }; }
  static Obj Tool(string n, string d, Obj props, params string[] req) { return new Obj { { "name", n }, { "description", d }, { "inputSchema", new Obj { { "type", "object" }, { "properties", props }, { "required", req } } }, { "annotations", new Obj { { "readOnlyHint", n == "windows" || n == "screenshot" || n == "wait" } } } }; }
  static object Tools() {
    Func<Obj> xy = () => new Obj { { "x", P("number", "最近一张截图里的横坐标") }, { "y", P("number", "纵坐标") } }; var click = xy(); click["button"] = new Obj { { "type", "string" }, { "enum", new[] { "left", "right", "middle" } } }; click["count"] = P("integer", "1 单击，2 双击"); var drag = xy(); drag["to_x"] = P("number", "终点横坐标"); drag["to_y"] = P("number", "终点纵坐标"); var sc = xy(); sc["amount"] = P("integer", "正数向下，负数向上");
    return new object[] {
      Tool("windows", "列出用户电脑上开着的窗口。", new Obj()),
      Tool("screenshot", "看用户的屏幕。给 window 就只截那个窗口（被挡住也能截），尽量这样用。动手前先截一张，操作后再截一张确认。网页优先用浏览器工具。", new Obj { { "window", P("string", "窗口标题或程序名的一部分；不填则截整个屏幕") } }),
      Tool("focus", "把某个窗口切到最前面。", new Obj { { "window", P("string", "窗口标题或程序名的一部分") } }, "window"),
      Tool("click", "点击。发送、购买、删除这类收不回的操作，先得到用户同意。", click, "x", "y"), Tool("drag", "按住拖动。", drag, "x", "y", "to_x", "to_y"), Tool("scroll", "滚动。", sc, "x", "y", "amount"),
      Tool("type", "在当前窗口打字。不要输入密码、银行卡、证件号。", new Obj { { "text", P("string", "要输入的文字") } }, "text"), Tool("key", "按键，例如 enter、ctrl+s；多个用空格隔开。", new Obj { { "keys", P("string", "按键") } }, "keys"), Tool("wait", "等几秒。", new Obj { { "seconds", P("number", "秒数，最多 20") } }, "seconds") };
  }
  static void Main(string[] argv) {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch { }
    if (argv.Length > 0 && argv[0] == "--selftest") { Console.WriteLine("mouse " + SendInput(1, new[] { M(1) }, Marshal.SizeOf(typeof(INPUT))) + " size " + Marshal.SizeOf(typeof(INPUT))); return; }
    var i = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); var o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true }; string line;
    while ((line = i.ReadLine()) != null) {
      if (line.Trim() == "") continue; Obj m; try { m = J.Deserialize<Obj>(line); } catch { continue; } object id; if (!m.TryGetValue("id", out id) || !m.ContainsKey("method")) continue; var p = m.ContainsKey("params") ? m["params"] as Obj ?? new Obj() : new Obj(); var r = new Obj { { "jsonrpc", "2.0" }, { "id", id } };
      switch (m["method"] + "") {
        case "initialize": r["result"] = new Obj { { "protocolVersion", p.ContainsKey("protocolVersion") ? p["protocolVersion"] : "2025-06-18" }, { "capabilities", new Obj { { "tools", new Obj() } } }, { "serverInfo", new Obj { { "name", "desk" }, { "version", "1.0" } } } }; break;
        case "ping": r["result"] = new Obj(); break; case "tools/list": r["result"] = new Obj { { "tools", Tools() } }; break;
        case "tools/call": try { r["result"] = new Obj { { "content", Call(p["name"] + "", (p.ContainsKey("arguments") ? p["arguments"] as Obj : null) ?? new Obj()) } }; } catch (Exception e) { r["result"] = new Obj { { "content", One(e is KeyNotFoundException ? "缺少参数" : e.Message) }, { "isError", true } }; } break;
        default: r["error"] = new Obj { { "code", -32601 }, { "message", "Method not found" } }; break;
      }
      o.WriteLine(J.Serialize(r));
    }
  }
}
