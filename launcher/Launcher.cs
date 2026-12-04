using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;

internal sealed class ConflictDialogWindow : Window
{
    private readonly Action _onRestart;
    private readonly Border _card;
    private bool _closing;

    public ConflictDialogWindow(string logoPath, Action onRestart)
    {
        _onRestart = onRestart;

        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ResizeMode = ResizeMode.NoResize;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        ShowInTaskbar = false;
        Topmost = true;
        Width = 340;
        Height = 250;

        TextOptions.SetTextFormattingMode(this, TextFormattingMode.Ideal);
        TextOptions.SetTextRenderingMode(this, TextRenderingMode.ClearType);
        RenderOptions.SetBitmapScalingMode(this, BitmapScalingMode.HighQuality);

        KeyDown += (s, e) => { if (e.Key == Key.Escape) FadeOutAndClose(); };

        var borderBrush = new LinearGradientBrush(
            Color.FromArgb(46, 255, 255, 255),
            Color.FromArgb(10, 255, 255, 255),
            90.0
        );

        _card = new Border
        {
            Width = 276,
            CornerRadius = new CornerRadius(22),
            BorderThickness = new Thickness(1),
            BorderBrush = borderBrush,
            Background = new SolidColorBrush(Color.FromArgb(248, 15, 16, 22)),
            Padding = new Thickness(22, 22, 22, 20),
            Opacity = 0.0,
            HorizontalAlignment = HorizontalAlignment.Center,
            VerticalAlignment = VerticalAlignment.Center,
            Effect = new DropShadowEffect
            {
                Color = Colors.Black,
                BlurRadius = 34,
                ShadowDepth = 12,
                Opacity = 0.56,
                Direction = 270
            }
        };

        var stack = new StackPanel { HorizontalAlignment = HorizontalAlignment.Center };

        if (!string.IsNullOrEmpty(logoPath) && File.Exists(logoPath))
        {
            var bmp = new BitmapImage();
            bmp.BeginInit();
            bmp.CacheOption = BitmapCacheOption.OnLoad;
            bmp.UriSource = new Uri(logoPath, UriKind.Absolute);
            bmp.DecodePixelWidth = 128;
            bmp.EndInit();
            bmp.Freeze();

            stack.Children.Add(new Image
            {
                Source = bmp,
                Width = 44,
                Height = 44,
                Margin = new Thickness(0, 0, 0, 12),
                Stretch = Stretch.Uniform
            });
        }

        stack.Children.Add(new TextBlock
        {
            Text = "原版 T3 Code 正在后台运行",
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 13.5,
            FontWeight = FontWeights.SemiBold,
            Foreground = new SolidColorBrush(Color.FromRgb(244, 245, 248)),
            HorizontalAlignment = HorizontalAlignment.Center
        });

        stack.Children.Add(new TextBlock
        {
            Text = "需先退出原版才能加载插件与开屏动画",
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 11.5,
            Foreground = new SolidColorBrush(Color.FromRgb(148, 154, 170)),
            HorizontalAlignment = HorizontalAlignment.Center,
            Margin = new Thickness(0, 5, 0, 16)
        });

        var actions = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            HorizontalAlignment = HorizontalAlignment.Center
        };

        var restartBtn = CreatePillButton("重启为插件版", true);
        restartBtn.Click += (s, e) =>
        {
            restartBtn.IsEnabled = false;
            var t = new Thread(() =>
            {
                _onRestart();
                Dispatcher.BeginInvoke((Action)FadeOutAndClose);
            }) { IsBackground = true };
            t.Start();
        };

        var cancelBtn = CreatePillButton("取消", false);
        cancelBtn.Margin = new Thickness(8, 0, 0, 0);
        cancelBtn.Click += (s, e) => FadeOutAndClose();

        actions.Children.Add(restartBtn);
        actions.Children.Add(cancelBtn);
        stack.Children.Add(actions);

        _card.Child = stack;
        Content = _card;

        Loaded += (s, e) =>
        {
            _card.BeginAnimation(OpacityProperty, new DoubleAnimation(0.0, 1.0, TimeSpan.FromMilliseconds(220)));
        };
    }

    private void FadeOutAndClose()
    {
        if (_closing) return;
        _closing = true;
        var anim = new DoubleAnimation(0.0, TimeSpan.FromMilliseconds(160));
        anim.Completed += (s, e) => Close();
        _card.BeginAnimation(OpacityProperty, anim);
    }

    private static Button CreatePillButton(string text, bool primary)
    {
        var bgNormal = primary
            ? new SolidColorBrush(Color.FromRgb(244, 245, 248))
            : new SolidColorBrush(Color.FromArgb(24, 255, 255, 255));
        var bgHover = primary
            ? new SolidColorBrush(Color.FromRgb(255, 255, 255))
            : new SolidColorBrush(Color.FromArgb(42, 255, 255, 255));

        var btn = new Button
        {
            Content = text,
            Cursor = Cursors.Hand,
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 11.5,
            FontWeight = primary ? FontWeights.SemiBold : FontWeights.Normal,
            Foreground = primary ? new SolidColorBrush(Color.FromRgb(15, 17, 23)) : Brushes.White,
            Padding = new Thickness(14, 7, 14, 7),
            BorderThickness = new Thickness(0),
            Background = bgNormal
        };

        var template = new ControlTemplate(typeof(Button));
        var bd = new FrameworkElementFactory(typeof(Border));
        bd.SetValue(Border.CornerRadiusProperty, new CornerRadius(9));
        bd.SetBinding(Border.BackgroundProperty, new System.Windows.Data.Binding("Background") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
        bd.SetBinding(Border.PaddingProperty, new System.Windows.Data.Binding("Padding") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
        var presenter = new FrameworkElementFactory(typeof(ContentPresenter));
        presenter.SetValue(HorizontalAlignmentProperty, HorizontalAlignment.Center);
        presenter.SetValue(VerticalAlignmentProperty, VerticalAlignment.Center);
        bd.AppendChild(presenter);
        template.VisualTree = bd;
        btn.Template = template;

        btn.MouseEnter += (s, e) => btn.Background = bgHover;
        btn.MouseLeave += (s, e) => btn.Background = bgNormal;
        return btn;
    }
}

internal enum EndpointProbeResult
{
    NotListening,
    T3Ready,
    PortConflict
}

internal enum ListenerOwnership
{
    NotListening,
    OwnedByT3,
    ForeignProcess
}

internal sealed class CdpTargetInfo
{
    public string Id;
    public string Title;
    public string Url;
    public string WsUrl;
}

internal static class TcpListenerInspector
{
    private const int AF_INET = 2;
    private const int TCP_TABLE_OWNER_PID_LISTENER = 3;
    private const uint ERROR_INSUFFICIENT_BUFFER = 122;
    private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

    [StructLayout(LayoutKind.Sequential)]
    private struct MIB_TCPROW_OWNER_PID
    {
        public uint state;
        public uint localAddr;
        public uint localPort;
        public uint remoteAddr;
        public uint remotePort;
        public uint owningPid;
    }

    [DllImport("iphlpapi.dll", SetLastError = true)]
    private static extern uint GetExtendedTcpTable(
        IntPtr pTcpTable,
        ref int dwOutBufLen,
        bool sort,
        int ipVersion,
        int tblClass,
        uint reserved);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, int dwProcessId);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(
        IntPtr hProcess,
        int dwFlags,
        StringBuilder lpExeName,
        ref int lpdwSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    public static List<int> GetListeningPidsOnIpv4Port(int port)
    {
        var loopbackPids = new List<int>();
        var wildcardPids = new List<int>();

        int bufferSize = 0;
        uint ret = GetExtendedTcpTable(IntPtr.Zero, ref bufferSize, false, AF_INET, TCP_TABLE_OWNER_PID_LISTENER, 0);
        if (ret != ERROR_INSUFFICIENT_BUFFER && ret != 0)
        {
            return loopbackPids;
        }
        if (bufferSize <= 0) return loopbackPids;

        IntPtr buffer = Marshal.AllocHGlobal(bufferSize);
        try
        {
            ret = GetExtendedTcpTable(buffer, ref bufferSize, false, AF_INET, TCP_TABLE_OWNER_PID_LISTENER, 0);
            if (ret != 0) return loopbackPids;

            int numEntries = Marshal.ReadInt32(buffer);
            IntPtr rowPtr = new IntPtr(buffer.ToInt64() + 4);
            int rowSize = Marshal.SizeOf(typeof(MIB_TCPROW_OWNER_PID));

            for (int i = 0; i < numEntries; i++)
            {
                var row = (MIB_TCPROW_OWNER_PID)Marshal.PtrToStructure(rowPtr, typeof(MIB_TCPROW_OWNER_PID));
                rowPtr = new IntPtr(rowPtr.ToInt64() + rowSize);

                int localPort = ((int)(row.localPort & 0xFF) << 8) | (int)((row.localPort >> 8) & 0xFF);
                if (localPort != port) continue;

                var ip = new IPAddress(row.localAddr);
                int pid = unchecked((int)row.owningPid);
                if (IPAddress.IsLoopback(ip))
                {
                    if (!loopbackPids.Contains(pid)) loopbackPids.Add(pid);
                }
                else if (ip.Equals(IPAddress.Any))
                {
                    if (!wildcardPids.Contains(pid)) wildcardPids.Add(pid);
                }
            }
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }

        // Exact 127.0.0.1 listener takes precedence over 0.0.0.0 wildcard bindings.
        return loopbackPids.Count > 0 ? loopbackPids : wildcardPids;
    }

    public static string TryGetProcessImagePath(int pid)
    {
        IntPtr handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (handle != IntPtr.Zero)
        {
            try
            {
                var sb = new StringBuilder(1024);
                int len = sb.Capacity;
                if (QueryFullProcessImageName(handle, 0, sb, ref len) && len > 0)
                {
                    return sb.ToString(0, len);
                }
            }
            catch { }
            finally
            {
                CloseHandle(handle);
            }
        }

        try
        {
            using (var p = Process.GetProcessById(pid))
            {
                return p.MainModule.FileName;
            }
        }
        catch
        {
            return null;
        }
    }

    public static List<int> GetListeningPortsForExecutable(string expectedExePath)
    {
        var ports = new List<int>();
        string fullExpected = null;
        if (!string.IsNullOrEmpty(expectedExePath))
        {
            try { fullExpected = System.IO.Path.GetFullPath(expectedExePath); } catch { }
        }

        int bufferSize = 0;
        uint ret = GetExtendedTcpTable(IntPtr.Zero, ref bufferSize, false, AF_INET, TCP_TABLE_OWNER_PID_LISTENER, 0);
        if ((ret != ERROR_INSUFFICIENT_BUFFER && ret != 0) || bufferSize <= 0) return ports;

        IntPtr buffer = Marshal.AllocHGlobal(bufferSize);
        try
        {
            ret = GetExtendedTcpTable(buffer, ref bufferSize, false, AF_INET, TCP_TABLE_OWNER_PID_LISTENER, 0);
            if (ret != 0) return ports;

            int numEntries = Marshal.ReadInt32(buffer);
            IntPtr rowPtr = new IntPtr(buffer.ToInt64() + 4);
            int rowSize = Marshal.SizeOf(typeof(MIB_TCPROW_OWNER_PID));

            for (int i = 0; i < numEntries; i++)
            {
                var row = (MIB_TCPROW_OWNER_PID)Marshal.PtrToStructure(rowPtr, typeof(MIB_TCPROW_OWNER_PID));
                rowPtr = new IntPtr(rowPtr.ToInt64() + rowSize);

                var ip = new IPAddress(row.localAddr);
                if (!IPAddress.IsLoopback(ip) && !ip.Equals(IPAddress.Any)) continue;

                int pid = unchecked((int)row.owningPid);
                var imagePath = TryGetProcessImagePath(pid);
                if (string.IsNullOrEmpty(imagePath)) continue;

                bool matches = false;
                if (!string.IsNullOrEmpty(fullExpected))
                {
                    try { matches = string.Equals(System.IO.Path.GetFullPath(imagePath), fullExpected, StringComparison.OrdinalIgnoreCase); }
                    catch { }
                }
                else
                {
                    var fileName = System.IO.Path.GetFileName(imagePath);
                    matches = string.Equals(fileName, "T3 Code (Beta).exe", StringComparison.OrdinalIgnoreCase) ||
                              string.Equals(fileName, "T3 Code.exe", StringComparison.OrdinalIgnoreCase);
                }

                if (matches)
                {
                    int localPort = ((int)(row.localPort & 0xFF) << 8) | (int)((row.localPort >> 8) & 0xFF);
                    if (localPort > 0 && !ports.Contains(localPort)) ports.Add(localPort);
                }
            }
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }

        return ports;
    }

    public static bool IsPortBindableOnLoopback(int port)
    {
        if (GetListeningPidsOnIpv4Port(port).Count > 0) return false;
        TcpListener probe = null;
        try
        {
            probe = new TcpListener(IPAddress.Loopback, port);
            probe.Server.ExclusiveAddressUse = true;
            probe.Start();
            return true;
        }
        catch
        {
            return false;
        }
        finally
        {
            if (probe != null)
            {
                try { probe.Stop(); } catch { }
            }
        }
    }

    public static int FindFreeLoopbackPort(int preferredPort)
    {
        int start = Math.Max(1024, Math.Min(65000, preferredPort));
        for (int p = start; p < start + 60; p++)
        {
            if (IsPortBindableOnLoopback(p)) return p;
        }
        // Fallback to OS-assigned ephemeral loopback port if the entire preferred range is busy.
        TcpListener ephem = null;
        try
        {
            ephem = new TcpListener(IPAddress.Loopback, 0);
            ephem.Start();
            return ((IPEndPoint)ephem.LocalEndpoint).Port;
        }
        finally
        {
            if (ephem != null)
            {
                try { ephem.Stop(); } catch { }
            }
        }
    }

    public static ListenerOwnership CheckListenerOwnership(int port, string expectedExePath, int expectedPid)
    {
        var pids = GetListeningPidsOnIpv4Port(port);
        if (pids.Count == 0) return ListenerOwnership.NotListening;

        if (expectedPid > 0)
        {
            return pids.Contains(expectedPid)
                ? ListenerOwnership.OwnedByT3
                : ListenerOwnership.ForeignProcess;
        }

        string fullExpected = null;
        if (!string.IsNullOrEmpty(expectedExePath))
        {
            try { fullExpected = System.IO.Path.GetFullPath(expectedExePath); } catch { }
        }

        foreach (int pid in pids)
        {
            var imagePath = TryGetProcessImagePath(pid);
            if (string.IsNullOrEmpty(imagePath)) continue;

            if (!string.IsNullOrEmpty(fullExpected))
            {
                try
                {
                    if (string.Equals(System.IO.Path.GetFullPath(imagePath), fullExpected, StringComparison.OrdinalIgnoreCase))
                    {
                        return ListenerOwnership.OwnedByT3;
                    }
                }
                catch { }
            }
            else
            {
                var fileName = System.IO.Path.GetFileName(imagePath);
                if (string.Equals(fileName, "T3 Code (Beta).exe", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(fileName, "T3 Code.exe", StringComparison.OrdinalIgnoreCase))
                {
                    return ListenerOwnership.OwnedByT3;
                }
            }
        }

        return ListenerOwnership.ForeignProcess;
    }
}

internal static class TargetEligibility
{
    public static bool IsT3CustomScheme(string scheme)
    {
        return string.Equals(scheme, "t3code", StringComparison.OrdinalIgnoreCase) ||
               string.Equals(scheme, "t3code-dev", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsEligiblePageUrl(string url)
    {
        if (string.IsNullOrEmpty(url)) return false;
        Uri u;
        if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
        var scheme = u.Scheme.ToLowerInvariant();
        if (IsT3CustomScheme(scheme)) return string.Equals(u.Host, "app", StringComparison.OrdinalIgnoreCase);
        if (scheme == "file" || scheme == "app") return true;
        if (scheme == "http" || scheme == "https")
        {
            return u.IsLoopback;
        }
        return false;
    }

    public static bool IsTrustedPreviewBridgeUrl(string url)
    {
        if (string.IsNullOrEmpty(url)) return false;
        Uri u;
        if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
        return IsT3CustomScheme(u.Scheme) && string.Equals(u.Authority, "app", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsEligibleT3Target(string title, string url)
    {
        if (!IsEligiblePageUrl(url)) return false;

        Uri u;
        if (Uri.TryCreate(url, UriKind.Absolute, out u) && IsT3CustomScheme(u.Scheme))
        {
            // T3 Code Desktop serves its renderer under `t3code://app/` (`t3code-dev://app/`).
            return string.Equals(u.Host, "app", StringComparison.OrdinalIgnoreCase);
        }

        var safeTitle = title ?? "";
        var safeUrl = url ?? "";

        if (safeTitle.IndexOf("T3 Code", StringComparison.OrdinalIgnoreCase) >= 0) return true;
        if (safeUrl.IndexOf("t3code", StringComparison.OrdinalIgnoreCase) >= 0) return true;

        return false;
    }

    public static string ComputePinnedOriginKey(string url)
    {
        if (string.IsNullOrEmpty(url)) return "";
        Uri u;
        if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return "";
        var scheme = u.Scheme.ToLowerInvariant();
        if (scheme == "http" || scheme == "https")
        {
            if (!u.IsLoopback) return "";
            // Match JS `location.origin` exact casing/format (`scheme://host` or `scheme://host:port`)
            return scheme + "://" + (u.IsDefaultPort ? u.Host.ToLowerInvariant() : (u.Host.ToLowerInvariant() + ":" + u.Port));
        }
        if (IsT3CustomScheme(scheme) || scheme == "app")
        {
            if (string.IsNullOrEmpty(u.Authority)) return "";
            return scheme + "://" + u.Authority.ToLowerInvariant();
        }
        if (scheme == "file")
        {
            // Pin exact directory prefix of the local app bundle (e.g. file:///C:/.../t3code/)
            var abs = u.AbsoluteUri;
            int q = abs.IndexOfAny(new[] { '?', '#' });
            if (q >= 0) abs = abs.Substring(0, q);
            int slash = abs.LastIndexOf('/');
            return slash >= 8 ? abs.Substring(0, slash + 1).ToLowerInvariant() : "file:///";
        }
        return "";
    }

    public static bool MatchesPinnedOrigin(string url, string pinnedOriginKey)
    {
        if (string.IsNullOrEmpty(pinnedOriginKey) || string.IsNullOrEmpty(url)) return false;
        if (pinnedOriginKey.StartsWith("file:", StringComparison.OrdinalIgnoreCase))
        {
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
            if (!string.Equals(u.Scheme, "file", StringComparison.OrdinalIgnoreCase)) return false;
            return u.AbsoluteUri.StartsWith(pinnedOriginKey, StringComparison.OrdinalIgnoreCase);
        }
        return string.Equals(ComputePinnedOriginKey(url), pinnedOriginKey, StringComparison.OrdinalIgnoreCase);
    }

    public static string WrapBundleWithPinnedOriginGuard(string rawBundle, string pinnedOriginKey)
    {
        var ser = new JavaScriptSerializer();
        var sb = new StringBuilder(rawBundle.Length + 512);
        sb.AppendLine("(() => {");
        sb.AppendLine("  if (window.top !== window.self) return;");
        sb.AppendLine("  const __pinnedOrigin = " + ser.Serialize(pinnedOriginKey) + ";");
        if (pinnedOriginKey.StartsWith("file:", StringComparison.OrdinalIgnoreCase))
        {
            sb.AppendLine("  if (window.location.protocol !== 'file:' || !window.location.href.toLowerCase().startsWith(__pinnedOrigin)) return;");
        }
        else if (pinnedOriginKey.StartsWith("t3code://", StringComparison.OrdinalIgnoreCase) ||
                 pinnedOriginKey.StartsWith("t3code-dev://", StringComparison.OrdinalIgnoreCase) ||
                 pinnedOriginKey.StartsWith("app://", StringComparison.OrdinalIgnoreCase))
        {
            sb.AppendLine("  if (window.location.protocol + '//' + window.location.host !== __pinnedOrigin) return;");
        }
        else
        {
            sb.AppendLine("  if (window.location.origin !== __pinnedOrigin) return;");
        }
        sb.AppendLine(rawBundle);
        sb.AppendLine("})();");
        return sb.ToString();
    }

    public static bool IsSafeLoopbackWsUrl(string wsUrl, int expectedPort)
    {
        Uri u;
        if (!Uri.TryCreate(wsUrl, UriKind.Absolute, out u)) return false;
        if (!string.Equals(u.Scheme, "ws", StringComparison.OrdinalIgnoreCase)) return false;
        if (!string.Equals(u.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(u.Host, "localhost", StringComparison.OrdinalIgnoreCase)) return false;
        return u.Port == expectedPort;
    }

    public static bool IsValidCdpVersionObject(Dictionary<string, object> verObj, int port)
    {
        if (verObj == null) return false;
        var browser = verObj.ContainsKey("Browser") && verObj["Browser"] != null ? Convert.ToString(verObj["Browser"]) : "";
        var protoVer = verObj.ContainsKey("Protocol-Version") && verObj["Protocol-Version"] != null ? Convert.ToString(verObj["Protocol-Version"]) : "";
        var ua = verObj.ContainsKey("User-Agent") && verObj["User-Agent"] != null ? Convert.ToString(verObj["User-Agent"]) : "";
        var wsUrl = verObj.ContainsKey("webSocketDebuggerUrl") && verObj["webSocketDebuggerUrl"] != null ? Convert.ToString(verObj["webSocketDebuggerUrl"]) : "";

        // Must be a genuine Chromium/Electron DevTools JSON payload (rejects HTML SPA pages like T3 server port 3773!).
        if (string.IsNullOrEmpty(browser) || string.IsNullOrEmpty(protoVer)) return false;
        if (!string.IsNullOrEmpty(wsUrl) && !IsSafeLoopbackWsUrl(wsUrl, port)) return false;

        return ua.IndexOf("Electron", StringComparison.OrdinalIgnoreCase) >= 0 ||
               ua.IndexOf("T3 Code", StringComparison.OrdinalIgnoreCase) >= 0 ||
               ua.IndexOf("T3Code", StringComparison.OrdinalIgnoreCase) >= 0 ||
               browser.IndexOf("T3 Code", StringComparison.OrdinalIgnoreCase) >= 0 ||
               browser.IndexOf("T3Code", StringComparison.OrdinalIgnoreCase) >= 0;
    }

    public static string FetchLoopbackJson(string url, int timeoutMs)
    {
        Uri u;
        if (!Uri.TryCreate(url, UriKind.Absolute, out u) ||
            !string.Equals(u.Scheme, "http", StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(u.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Refusing non-loopback CDP HTTP request: " + url);
        }

        var req = (HttpWebRequest)WebRequest.Create(u);
        req.Timeout = timeoutMs;
        req.ReadWriteTimeout = timeoutMs;
        req.AllowAutoRedirect = false;
        req.Proxy = null;

        using (var resp = (HttpWebResponse)req.GetResponse())
        {
            int code = (int)resp.StatusCode;
            if (code >= 300 && code < 400)
            {
                throw new InvalidOperationException("PORT_CONFLICT");
            }
            if (resp.StatusCode != HttpStatusCode.OK)
            {
                throw new InvalidOperationException("Unexpected HTTP status " + code);
            }
            using (var reader = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                return reader.ReadToEnd();
            }
        }
    }
}

/// <summary>
/// Persistent per-target CDP WebSocket session built directly on Windows .NET ClientWebSocket.
/// Zero Node.js or third-party runtime dependency on Windows.
/// </summary>
internal sealed class NativeTargetSession : IDisposable
{
    private sealed class ExecutionContext
    {
        public int Id;
        public string FrameId;
        public string Origin;
        public bool IsDefault;
        public string UniqueId;
    }

    private readonly CdpTargetInfo _target;
    private readonly Action<string> _onClosed;
    private readonly Action<string, string, string> _onMainFrameNavigated;
    private readonly ClientWebSocket _ws = new ClientWebSocket();
    private readonly CancellationTokenSource _cts = new CancellationTokenSource();
    private readonly SemaphoreSlim _sendLock = new SemaphoreSlim(1, 1);
    private readonly object _pendingLock = new object();
    private readonly Dictionary<int, TaskCompletionSource<Dictionary<string, object>>> _pending =
        new Dictionary<int, TaskCompletionSource<Dictionary<string, object>>>();
    private readonly object _contextsLock = new object();
    private readonly Dictionary<int, ExecutionContext> _contexts = new Dictionary<int, ExecutionContext>();
    private int _nextId;
    private string _newDocScriptId;
    private volatile string _pinnedOriginKey;
    private string _mainFrameId;
    private int _contextRevision;
    private int _appliedContextRevision;
    private bool _bridgeDelivered;
    private string _lastTargetUrl = "";
    private int _closed;

    public bool IsClosed { get { return Volatile.Read(ref _closed) != 0 || _ws.State != WebSocketState.Open; } }

    public bool NeedsReapply(string targetUrl, bool hasBridge)
    {
        return Volatile.Read(ref _contextRevision) != Volatile.Read(ref _appliedContextRevision) ||
            (hasBridge && !_bridgeDelivered && _lastTargetUrl != targetUrl && TargetEligibility.IsTrustedPreviewBridgeUrl(targetUrl));
    }

    public NativeTargetSession(
        CdpTargetInfo target,
        Action<string> onClosed,
        Action<string, string, string> onMainFrameNavigated)
    {
        _target = target;
        _onClosed = onClosed;
        _onMainFrameNavigated = onMainFrameNavigated;
    }

    public async Task ConnectAsync()
    {
        using (var openCts = CancellationTokenSource.CreateLinkedTokenSource(_cts.Token))
        {
            openCts.CancelAfter(6000);
            await _ws.ConnectAsync(new Uri(_target.WsUrl), openCts.Token);
        }

        // Start receiving CDP replies and lifecycle events before enabling the domains.
        var unused = Task.Run((Func<Task>)ReceiveLoopAsync);
        await SendAsync("Page.enable", new Dictionary<string, object>());
        await SendAsync("Runtime.enable", new Dictionary<string, object>());
    }

    private async Task ReceiveLoopAsync()
    {
        var buffer = new byte[16384];
        try
        {
            while (!_cts.IsCancellationRequested && _ws.State == WebSocketState.Open)
            {
                using (var ms = new MemoryStream())
                {
                    WebSocketReceiveResult result;
                    do
                    {
                        result = await _ws.ReceiveAsync(new ArraySegment<byte>(buffer), _cts.Token);
                        if (result.MessageType == WebSocketMessageType.Close)
                        {
                            CloseInternal();
                            return;
                        }
                        if (result.Count > 0)
                        {
                            ms.Write(buffer, 0, result.Count);
                        }
                    } while (!result.EndOfMessage);

                    if (result.MessageType != WebSocketMessageType.Text) continue;

                    var json = Encoding.UTF8.GetString(ms.ToArray());
                    try
                    {
                        var ser = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
                        var msg = ser.DeserializeObject(json) as Dictionary<string, object>;
                        if (msg == null) continue;

                        if (msg.ContainsKey("id"))
                        {
                            int id = Convert.ToInt32(msg["id"]);
                            TaskCompletionSource<Dictionary<string, object>> tcs = null;
                            lock (_pendingLock)
                            {
                                if (_pending.TryGetValue(id, out tcs))
                                {
                                    _pending.Remove(id);
                                }
                            }
                            if (tcs != null)
                            {
                                if (msg.ContainsKey("error") && msg["error"] != null)
                                {
                                    tcs.TrySetException(new Exception("CDP error: " + ser.Serialize(msg["error"])));
                                }
                                else
                                {
                                    var res = msg.ContainsKey("result")
                                        ? msg["result"] as Dictionary<string, object>
                                        : null;
                                    tcs.TrySetResult(res ?? new Dictionary<string, object>());
                                }
                            }
                        }
                        else
                        {
                            HandleEvent(GetField(msg, "method") as string, GetField(msg, "params") as Dictionary<string, object>);
                        }
                    }
                    catch
                    {
                        // Ignore malformed or unrelated CDP event frames.
                    }
                }
            }
        }
        catch
        {
            // Connection dropped or cancelled.
        }
        finally
        {
            CloseInternal();
        }
    }

    private static object GetField(Dictionary<string, object> data, string name)
    {
        object value;
        return data != null && data.TryGetValue(name, out value) ? value : null;
    }

    private void HandleEvent(string method, Dictionary<string, object> parameters)
    {
        if (method == "Page.frameNavigated")
        {
            var frame = GetField(parameters, "frame") as Dictionary<string, object>;
            if (frame == null || !string.IsNullOrEmpty(GetField(frame, "parentId") as string)) return;
            lock (_contextsLock)
            {
                _mainFrameId = GetField(frame, "id") as string;
                Interlocked.Increment(ref _contextRevision);
            }
            if (_onMainFrameNavigated != null)
                _onMainFrameNavigated(_target.Id, GetField(frame, "url") as string, _pinnedOriginKey ?? "");
            return;
        }

        lock (_contextsLock)
        {
            switch (method)
            {
                case "Runtime.executionContextCreated":
                    var data = GetField(parameters, "context") as Dictionary<string, object>;
                    var aux = GetField(data, "auxData") as Dictionary<string, object>;
                    var id = GetField(data, "id");
                    var isDefault = GetField(aux, "isDefault");
                    if (!(id is int) || !object.Equals(isDefault, true)) break;
                    var context = new ExecutionContext
                    {
                        Id = (int)id,
                        FrameId = GetField(aux, "frameId") as string,
                        Origin = GetField(data, "origin") as string,
                        IsDefault = (bool)isDefault,
                        UniqueId = GetField(data, "uniqueId") as string
                    };
                    _contexts[context.Id] = context;
                    if (context.FrameId == _mainFrameId) Interlocked.Increment(ref _contextRevision);
                    break;
                case "Runtime.executionContextDestroyed":
                    var destroyedId = GetField(parameters, "executionContextId");
                    ExecutionContext destroyed;
                    if (destroyedId is int && _contexts.TryGetValue((int)destroyedId, out destroyed))
                    {
                        _contexts.Remove(destroyed.Id);
                        if (destroyed.FrameId == _mainFrameId) Interlocked.Increment(ref _contextRevision);
                    }
                    break;
                case "Runtime.executionContextsCleared":
                    _contexts.Clear();
                    Interlocked.Increment(ref _contextRevision);
                    break;
            }
        }
    }

    public async Task<Dictionary<string, object>> SendAsync(string method, Dictionary<string, object> parameters)
    {
        int id = Interlocked.Increment(ref _nextId);
        var tcs = new TaskCompletionSource<Dictionary<string, object>>();
        lock (_pendingLock)
        {
            if (IsClosed) throw new InvalidOperationException("CDP session is closed.");
            _pending[id] = tcs;
        }

        var payloadObj = new Dictionary<string, object>
        {
            { "id", id },
            { "method", method },
            { "params", parameters ?? new Dictionary<string, object>() }
        };
        var ser = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
        var bytes = Encoding.UTF8.GetBytes(ser.Serialize(payloadObj));

        bool entered = false;
        try
        {
            await _sendLock.WaitAsync(_cts.Token);
            entered = true;
            using (var sendCts = CancellationTokenSource.CreateLinkedTokenSource(_cts.Token))
            {
                sendCts.CancelAfter(8000);
                await _ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, sendCts.Token);
            }
        }
        catch
        {
            lock (_pendingLock) { _pending.Remove(id); }
            throw;
        }
        finally
        {
            if (entered)
            {
                try { _sendLock.Release(); } catch { }
            }
        }

        var completed = await Task.WhenAny(tcs.Task, Task.Delay(8000, _cts.Token));
        if (completed != tcs.Task)
        {
            lock (_pendingLock) { _pending.Remove(id); }
            throw new TimeoutException("CDP timeout calling " + method);
        }
        return await tcs.Task;
    }

    public async Task ClearRegisteredScriptAsync()
    {
        if (string.IsNullOrEmpty(_newDocScriptId)) return;
        var idToRemove = _newDocScriptId;
        _newDocScriptId = null;
        try
        {
            await SendAsync("Page.removeScriptToEvaluateOnNewDocument", new Dictionary<string, object>
            {
                { "identifier", idToRemove }
            });
        }
        catch { }
    }

    public async Task<bool> ApplyBundleAsync(string source, CdpTargetInfo target, string hostBridgeSnippet)
    {
        // Keep context events during this apply visible to the next sync.
        Volatile.Write(ref _appliedContextRevision, Volatile.Read(ref _contextRevision));
        var targetUrl = target.Url ?? "";
        _lastTargetUrl = targetUrl;
        var result = await SendAsync("Page.getFrameTree", new Dictionary<string, object>());
        var frameTree = GetField(result, "frameTree") as Dictionary<string, object>;
        var mainFrame = GetField(frameTree, "frame") as Dictionary<string, object>;
        var frameId = GetField(mainFrame, "id") as string;
        var liveUrl = GetField(mainFrame, "url") as string;
        var securityOrigin = GetField(mainFrame, "securityOrigin") as string;
        var pinnedOrigin = TargetEligibility.ComputePinnedOriginKey(liveUrl);
        if (string.IsNullOrEmpty(frameId) || string.IsNullOrEmpty(pinnedOrigin) ||
            !TargetEligibility.IsEligibleT3Target(target.Title, liveUrl))
        {
            _bridgeDelivered = false;
            _pinnedOriginKey = null;
            await ClearRegisteredScriptAsync();
            return false;
        }

        lock (_contextsLock) { _mainFrameId = frameId; }
        _pinnedOriginKey = pinnedOrigin;
        var guardedSource = TargetEligibility.WrapBundleWithPinnedOriginGuard(source, pinnedOrigin);

        await ClearRegisteredScriptAsync();

        // Future documents receive the bundle only. The bridge requires a verified live context.
        var added = await SendAsync("Page.addScriptToEvaluateOnNewDocument", new Dictionary<string, object>
        {
            { "source", guardedSource }
        });
        if (added.ContainsKey("identifier") && added["identifier"] != null)
        {
            _newDocScriptId = Convert.ToString(added["identifier"]);
        }

        ExecutionContext context = null;
        lock (_contextsLock)
        {
            foreach (var candidate in _contexts.Values)
            {
                if (!candidate.IsDefault || candidate.FrameId != frameId) continue;
                if (context != null)
                {
                    context = null;
                    break;
                }
                context = candidate;
            }
        }
        bool hasUniqueContextId = context != null && !string.IsNullOrEmpty(context.UniqueId);
        bool canSendBridge = !string.IsNullOrEmpty(hostBridgeSnippet) && hasUniqueContextId && context.Origin == pinnedOrigin &&
            TargetEligibility.IsTrustedPreviewBridgeUrl(liveUrl) && TargetEligibility.IsTrustedPreviewBridgeUrl(targetUrl) &&
            TargetEligibility.ComputePinnedOriginKey(targetUrl) == pinnedOrigin &&
            (string.IsNullOrEmpty(securityOrigin) || securityOrigin == pinnedOrigin);
        var expression = canSendBridge
            ? TargetEligibility.WrapBundleWithPinnedOriginGuard(hostBridgeSnippet + "\n" + source, pinnedOrigin)
            : guardedSource;
        var evaluateParams = new Dictionary<string, object>
        {
            { "expression", expression },
            { "awaitPromise", false },
            { "returnByValue", true }
        };
        // Chromium's unique ID cannot be recycled across processes during navigation.
        if (context != null)
        {
            if (hasUniqueContextId) evaluateParams.Add("uniqueContextId", context.UniqueId);
            else evaluateParams.Add("contextId", context.Id);
        }
        var evalRes = await SendAsync("Runtime.evaluate", evaluateParams);
        if (evalRes.ContainsKey("exceptionDetails") && evalRes["exceptionDetails"] != null)
        {
            throw new Exception("Bundle runtime evaluation error");
        }
        _bridgeDelivered = canSendBridge;
        return true;
    }

    private void CloseInternal()
    {
        if (Interlocked.Exchange(ref _closed, 1) != 0) return;
        try { _cts.Cancel(); } catch { }
        lock (_pendingLock)
        {
            foreach (var kv in _pending)
            {
                kv.Value.TrySetCanceled();
            }
            _pending.Clear();
        }
        try { _ws.Dispose(); } catch { }
        if (_onClosed != null) _onClosed(_target.Id);
    }

    public void Dispose()
    {
        CloseInternal();
    }
}

internal sealed class NativePreviewServer : IDisposable
{
    private const int MaxHeaders = 16 * 1024;
    private const int MaxBody = 64 * 1024;
    private const int MaxDocument = 10 * 1024 * 1024;
    private const string SvgCsp = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    private const string ViewerCsp =
        "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net https://unpkg.com; " +
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com; " +
        "font-src 'self' https://cdn.jsdelivr.net https://unpkg.com; img-src 'self' https: http: data: blob:; " +
        "media-src 'self' https: http:; connect-src 'self' https://cdn.jsdelivr.net https://unpkg.com; " +
        "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

    private static readonly Regex Markdown = new Regex(@"\.(md|markdown|mdx|mdown|mkd|mkdn)\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex LocalOrigin = new Regex(@"\Ahttps?://(?:localhost|127\.0\.0\.1)(?::([0-9]{1,5}))?\z");
    private static readonly Regex ViewRoute = new Regex(@"\A/view/([a-f0-9]{24})(/?)\z");
    private static readonly Regex DocRoute = new Regex(@"\A/api/doc/([a-f0-9]{24})/(meta|content|asset|follow-link)\z");
    private static readonly Regex DrivePath = new Regex(@"\A[A-Za-z]:[\\/]");
    private static readonly Regex DeviceName = new Regex(@"\A(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|\z)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly HashSet<string> ViewerFiles = new HashSet<string> { "viewer.html", "viewer.css", "viewer.js", "md-parser.js", "favicon.svg" };
    private static readonly Dictionary<string, string> MediaTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".jpeg", "image/jpeg" },
        { ".gif", "image/gif" }, { ".webp", "image/webp" }, { ".svg", "image/svg+xml" },
        { ".ico", "image/x-icon" }, { ".bmp", "image/bmp" }, { ".avif", "image/avif" },
        { ".mp4", "video/mp4" }, { ".webm", "video/webm" }, { ".mp3", "audio/mpeg" },
        { ".wav", "audio/wav" }, { ".ogg", "audio/ogg" }, { ".pdf", "application/pdf" }
    };
    private static readonly Dictionary<string, string> StaticTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" },
        { ".woff2", "font/woff2" }, { ".woff", "font/woff" }, { ".ttf", "font/ttf" }, { ".svg", "image/svg+xml" }
    };

    private sealed class PreviewError : Exception
    {
        public readonly int Status;
        public PreviewError(int status, string message) : base(message) { Status = status; }
    }

    private sealed class Document
    {
        public string Id;
        public string FilePath;
        public string Root;
        public string Key;
        public LinkedListNode<Document> Link;
    }

    private sealed class Request
    {
        public string Method;
        public string Resource;
        public string Query;
        public byte[] Body;
        public Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        public string Header(string name)
        {
            string value;
            return Headers.TryGetValue(name, out value) ? value : null;
        }

        public Dictionary<string, object> Json()
        {
            if (Body.Length == 0) throw new PreviewError(400, "Content-Length required");
            try
            {
                var input = new UTF8Encoding(false, true).GetString(Body);
                if (input.StartsWith("\uFEFF", StringComparison.Ordinal)) input = input.Substring(1);
                var result = Serializer().DeserializeObject(input) as Dictionary<string, object>;
                if (result == null) throw new FormatException();
                return result;
            }
            catch (Exception ex)
            {
                if (!(ex is ArgumentException) && !(ex is InvalidOperationException) && !(ex is FormatException)) throw;
                throw new PreviewError(400, "Invalid JSON body");
            }
        }
    }

    private sealed class Response
    {
        private readonly NetworkStream _stream;
        public bool Started;
        public readonly Dictionary<string, string> Headers = new Dictionary<string, string> {
            { "Connection", "close" }, { "X-Content-Type-Options", "nosniff" },
            { "Referrer-Policy", "no-referrer" }, { "Cross-Origin-Resource-Policy", "same-origin" },
            { "Cache-Control", "no-store" }
        };

        public Response(NetworkStream stream) { _stream = stream; }

        public void Start(int status, long length, string type)
        {
            var line = new StringBuilder("HTTP/1.1 " + status + " " + Reason(status) + "\r\n");
            if (status != 204) line.Append("Content-Length: ").Append(length).Append("\r\n");
            if (type != null) line.Append("Content-Type: ").Append(type).Append("\r\n");
            foreach (var header in Headers) line.Append(header.Key).Append(": ").Append(header.Value).Append("\r\n");
            line.Append("\r\n");
            byte[] data = Encoding.ASCII.GetBytes(line.ToString());
            Started = true;
            _stream.Write(data, 0, data.Length);
        }

        public void Json(int status, object data)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(Serializer().Serialize(data));
            Start(status, bytes.Length, "application/json; charset=utf-8");
            _stream.Write(bytes, 0, bytes.Length);
        }

        public void File(FileStream file, string type, string csp)
        {
            if (csp != null) Headers["Content-Security-Policy"] = csp;
            long remaining = file.Length;
            Start(200, remaining, type);
            var buffer = new byte[65536];
            while (remaining > 0)
            {
                int read = file.Read(buffer, 0, (int)Math.Min(remaining, buffer.Length));
                if (read == 0) break;
                _stream.Write(buffer, 0, read);
                remaining -= read;
            }
        }
    }

    private readonly string _staticRoot;
    private readonly TcpListener _listener;
    private readonly object _gate = new object();
    private readonly Dictionary<string, Document> _documents = new Dictionary<string, Document>(StringComparer.Ordinal);
    private readonly Dictionary<string, Document> _keys = new Dictionary<string, Document>(StringComparer.OrdinalIgnoreCase);
    private readonly LinkedList<Document> _recent = new LinkedList<Document>();
    private readonly HashSet<TcpClient> _clients = new HashSet<TcpClient>();
    private bool _disposed;

    public readonly string Token;
    public readonly string BaseUrl;

    public NativePreviewServer(string rootDir, int requestedPort)
    {
        _staticRoot = Path.Combine(rootDir, "preview");
        Token = Hex(32);
        _listener = new TcpListener(IPAddress.Loopback, requestedPort);
        _listener.ExclusiveAddressUse = true;
        _listener.Start();
        BaseUrl = "http://127.0.0.1:" + ((IPEndPoint)_listener.LocalEndpoint).Port;
        Task.Run((Func<Task>)AcceptAsync);
    }

    private async Task AcceptAsync()
    {
        try
        {
            while (true)
            {
                var client = await _listener.AcceptTcpClientAsync();
                lock (_gate)
                {
                    if (_disposed || _clients.Count >= 64)
                    {
                        client.Close();
                        continue;
                    }
                    _clients.Add(client);
                }
                var requestTask = Task.Run(() => Handle(client));
            }
        }
        catch (ObjectDisposedException) { }
        catch (SocketException) { }
    }

    private void Handle(TcpClient client)
    {
        try
        {
            using (client)
            {
                client.SendTimeout = 10000;
                var stream = client.GetStream();
                var res = new Response(stream);
                try
                {
                    var req = ReadRequest(stream);
                    if (req != null) Route(req, res);
                }
                catch (PreviewError error)
                {
                    if (!res.Started) res.Json(error.Status, new { ok = false, error = error.Message });
                }
                catch (IOException) { }
                catch (Exception)
                {
                    if (!res.Started) res.Json(500, new { ok = false, error = "Preview request failed" });
                }
            }
        }
        catch (IOException) { }
        catch (ObjectDisposedException) { }
        finally { lock (_gate) _clients.Remove(client); }
    }

    private static int ReadBefore(NetworkStream stream, byte[] data, int start, int count, Stopwatch clock)
    {
        long remaining = 10000 - clock.ElapsedMilliseconds;
        if (remaining <= 0) throw new PreviewError(408, "Request timed out");
        stream.ReadTimeout = (int)remaining;
        try { return stream.Read(data, start, count); }
        catch (IOException ex)
        {
            var socket = ex.InnerException as SocketException;
            if (socket != null && socket.SocketErrorCode == SocketError.TimedOut)
                throw new PreviewError(408, "Request timed out");
            throw;
        }
    }

    private static Request ReadRequest(NetworkStream stream)
    {
        var bytes = new byte[MaxHeaders + 4096];
        var clock = Stopwatch.StartNew();
        int size = 0, bodyOffset = 0;
        while (bodyOffset == 0)
        {
            int read = ReadBefore(stream, bytes, size, Math.Min(4096, bytes.Length - size), clock);
            if (read == 0) return null;
            int previousSize = size;
            size += read;
            for (int i = Math.Max(0, previousSize - 3); i <= size - 4; i++)
            {
                if (bytes[i] == 13 && bytes[i + 1] == 10 && bytes[i + 2] == 13 && bytes[i + 3] == 10)
                {
                    bodyOffset = i + 4;
                    break;
                }
            }
            if ((bodyOffset == 0 ? size : bodyOffset) > MaxHeaders)
                throw new PreviewError(431, "Request headers too large");
        }
        var lines = Encoding.ASCII.GetString(bytes, 0, bodyOffset - 4).Split(new[] { "\r\n" }, StringSplitOptions.None);
        var first = lines[0].Split(' ');
        if (first.Length != 3 || (first[2] != "HTTP/1.1" && first[2] != "HTTP/1.0") ||
            !Regex.IsMatch(first[0], @"\A[A-Z]+\z") || !first[1].StartsWith("/", StringComparison.Ordinal) ||
            first[1].StartsWith("//", StringComparison.Ordinal) || first[1].IndexOfAny(new[] { '\\', '#', '\t', '\0', '\r', '\n' }) >= 0)
            throw new PreviewError(400, "Invalid request target");
        var req = new Request { Method = first[0] };
        int query = first[1].IndexOf('?');
        req.Resource = query < 0 ? first[1] : first[1].Substring(0, query);
        req.Query = query < 0 ? "" : first[1].Substring(query);
        for (int i = 1; i < lines.Length; i++)
        {
            int colon = lines[i].IndexOf(':');
            if (colon < 1) throw new PreviewError(400, "Invalid request header");
            string name = lines[i].Substring(0, colon);
            string value = lines[i].Substring(colon + 1).Trim(' ', '\t');
            if (!Regex.IsMatch(name, @"\A[!#$%&'*+.^_\x60|~0-9A-Za-z-]+\z") ||
                Regex.IsMatch(value, @"[\x00-\x08\x0A-\x1F\x7F]"))
                throw new PreviewError(400, "Invalid request header");
            if (req.Headers.ContainsKey(name))
            {
                if (!string.Equals(name, "Access-Control-Request-Headers", StringComparison.OrdinalIgnoreCase))
                    throw new PreviewError(400, "Invalid request header");
                req.Headers[name] = req.Headers[name] + ", " + value;
            }
            else
            {
                req.Headers.Add(name, value);
            }
        }
        if (req.Header("Expect") != null) throw new PreviewError(417, "Expect is not supported");
        if (req.Header("Transfer-Encoding") != null) throw new PreviewError(400, "Content-Length required");
        string declared = req.Header("Content-Length");
        int length = 0;
        if (declared != null)
        {
            if (!Regex.IsMatch(declared, @"\A[0-9]+\z")) throw new PreviewError(400, "Invalid Content-Length");
            if (!int.TryParse(declared, out length) || length > MaxBody) throw new PreviewError(413, "Request body too large");
        }
        req.Body = new byte[length];
        int copied = Math.Min(size - bodyOffset, length);
        Buffer.BlockCopy(bytes, bodyOffset, req.Body, 0, copied);
        while (copied < length)
        {
            int read = ReadBefore(stream, req.Body, copied, length - copied, clock);
            if (read == 0) throw new PreviewError(400, "Incomplete request body");
            copied += read;
        }
        return req;
    }

    private void Route(Request req, Response res)
    {
        if (req.Header("Host") != BaseUrl.Substring("http://".Length)) throw new PreviewError(403, "Invalid Host header");
        if (req.Method == "GET" && req.Resource == "/health")
        {
            res.Json(200, new { ok = true, version = 1 });
            return;
        }
        if (req.Resource == "/api/md/open" && (req.Method == "POST" || req.Method == "OPTIONS"))
        {
            string origin = req.Header("Origin");
            res.Headers["Vary"] = "Origin";
            bool originStripped = origin == null;
            if (!originStripped && !EligibleOrigin(origin)) throw new PreviewError(403, "Origin is not allowed");
            if (req.Method == "OPTIONS")
            {
                if (originStripped && !ValidStrippedPreflight(req)) throw new PreviewError(403, "Origin is not allowed");
                res.Headers["Access-Control-Allow-Origin"] = originStripped ? "*" : origin;
                res.Headers["Access-Control-Allow-Private-Network"] = "true";
                res.Headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
                res.Headers["Access-Control-Allow-Headers"] = "Content-Type, X-T3PM-Token";
                res.Headers["Cross-Origin-Resource-Policy"] = "cross-origin";
                res.Start(204, 0, null);
                return;
            }
            if (!ValidToken(req.Header("X-T3PM-Token"))) throw new PreviewError(403, "Invalid preview token");
            res.Headers["Access-Control-Allow-Origin"] = originStripped ? "*" : origin;
            res.Headers["Access-Control-Allow-Private-Network"] = "true";
            res.Headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
            res.Headers["Access-Control-Allow-Headers"] = "Content-Type, X-T3PM-Token";
            res.Headers["Cross-Origin-Resource-Policy"] = "cross-origin";
            var body = req.Json();
            object workspaceRoot;
            body.TryGetValue("workspaceRoot", out workspaceRoot);
            if (workspaceRoot != null && !(workspaceRoot is string)) throw new PreviewError(400, "Invalid workspace root");
            SendRegistered(res, RegisterFile(Field(body, "filePath"), workspaceRoot as string), Field(body, "theme"));
            return;
        }
        if (req.Method == "GET" && req.Resource.StartsWith("/__t3md/", StringComparison.Ordinal))
        {
            string relative = req.Resource.Substring("/__t3md/".Length);
            if (!Regex.IsMatch(relative, @"\A[A-Za-z0-9_@./-]+\z") || !ValidPath(relative))
                throw new PreviewError(404, "Preview asset not found");
            string ext = Path.GetExtension(relative);
            string type;
            bool vendor = relative.StartsWith("vendor/", StringComparison.Ordinal) &&
                Array.TrueForAll(relative.Split('/'), part => part.Length > 0 && part != "." && part != "..") &&
                !string.Equals(ext, ".html", StringComparison.OrdinalIgnoreCase);
            if (!StaticTypes.TryGetValue(ext, out type) || (!ViewerFiles.Contains(relative) && !vendor))
                throw new PreviewError(404, "Preview asset not found");
            string csp = ext.Equals(".svg", StringComparison.OrdinalIgnoreCase) ? SvgCsp : relative == "viewer.html" ? ViewerCsp : null;
            ServeFile(res, Path.Combine(_staticRoot, relative), _staticRoot, type, csp);
            return;
        }
        var view = ViewRoute.Match(req.Resource);
        var api = DocRoute.Match(req.Resource);
        Document doc;
        lock (_gate) _documents.TryGetValue((view.Success ? view : api).Groups[1].Value, out doc);
        if (doc == null) throw new PreviewError(404, "Preview not found");
        if (view.Success && req.Method == "GET")
        {
            Touch(doc);
            if (view.Groups[2].Length == 0)
            {
                res.Headers["Location"] = req.Resource + "/" + req.Query;
                res.Start(302, 0, null);
            }
            else ServeFile(res, Path.Combine(_staticRoot, "viewer.html"), _staticRoot, StaticTypes[".html"], ViewerCsp);
            return;
        }
        string action = api.Groups[2].Value;
        if (req.Method == "GET" && action == "meta")
        {
            try
            {
                var info = InspectFile(doc.FilePath, doc.Root, 404);
                Touch(doc);
                res.Json(200, Metadata(doc, info.LastWriteTimeUtc, info.Length));
            }
            catch (PreviewError ex)
            {
                if (ex.Status != 404) throw;
                res.Json(200, new { ok = true, exists = false, etag = (string)null });
            }
            return;
        }
        if (req.Method == "GET" && action == "content")
        {
            using (var file = OpenChecked(doc.FilePath, doc.Root))
            {
                long length = file.Length;
                long written;
                if (!GetFileTime(file.SafeFileHandle, IntPtr.Zero, IntPtr.Zero, out written))
                    throw new PreviewError(403, "File is unavailable");
                DateTime modified = DateTime.FromFileTimeUtc(written);
                CheckSize(length);
                var bytes = new byte[length + 1];
                int offset = 0;
                while (offset < bytes.Length)
                {
                    int read = file.Read(bytes, offset, bytes.Length - offset);
                    if (read == 0) break;
                    offset += read;
                }
                CheckSize(offset);
                string source = Encoding.UTF8.GetString(bytes, 0, offset);
                var data = Metadata(doc, modified, length);
                data["content"] = source.StartsWith("\uFEFF", StringComparison.Ordinal) ? source.Substring(1) : source;
                Touch(doc);
                res.Json(200, data);
            }
            return;
        }
        if (req.Method == "GET" && action == "asset")
        {
            string value = QueryField(req.Query, "p");
            if (!RelativePath(value)) throw new PreviewError(403, "Invalid relative path");
            string ext = Path.GetExtension(value);
            string type;
            if (!MediaTypes.TryGetValue(ext, out type)) throw new PreviewError(403, "Asset type is not allowed");
            string candidate = FullPath(Path.Combine(Path.GetDirectoryName(doc.FilePath), value));
            Touch(doc);
            ServeFile(res, candidate, doc.Root, type, ext.Equals(".svg", StringComparison.OrdinalIgnoreCase) ? SvgCsp : null);
            return;
        }
        if (req.Method == "POST" && action == "follow-link")
        {
            string origin = req.Header("Origin");
            if (origin != null && origin != BaseUrl) throw new PreviewError(403, "Origin is not allowed");
            var body = req.Json();
            string value = Field(body, "path");
            if (!RelativePath(value) || !Markdown.IsMatch(value)) throw new PreviewError(403, "Invalid Markdown link");
            Touch(doc);
            SendRegistered(res, RegisterFile(FullPath(Path.Combine(Path.GetDirectoryName(doc.FilePath), value)), doc.Root), Field(body, "theme"));
            return;
        }
        throw new PreviewError(404, "Preview route not found");
    }

    private string RegisterFile(string filePath, string workspaceRoot)
    {
        if (!AbsolutePath(filePath) || !Markdown.IsMatch(filePath) || (!string.IsNullOrEmpty(workspaceRoot) && !AbsolutePath(workspaceRoot)))
            throw new PreviewError(400, "Expected an absolute Markdown file path and optional workspace root");
        string candidate = FullPath(filePath);
        string root = string.IsNullOrEmpty(workspaceRoot) ? Path.GetDirectoryName(candidate) : FullPath(workspaceRoot);
        if (!Within(root, candidate)) throw new PreviewError(403, "Path is outside the preview root");
        if ((InspectPath(root, 400) & FileAttributes.Directory) == 0) throw new PreviewError(400, "Invalid workspace root");
        CheckSize(InspectFile(candidate, root, 400).Length);
        string key = root + "\0" + candidate;
        lock (_gate)
        {
            Document doc;
            if (!_keys.TryGetValue(key, out doc))
            {
                doc = new Document { Id = Hex(12), FilePath = candidate, Root = root, Key = key };
                _keys.Add(key, doc);
                _documents.Add(doc.Id, doc);
            }
            Touch(doc);
            if (_recent.Count > 256)
            {
                var oldest = _recent.First.Value;
                _recent.RemoveFirst();
                oldest.Link = null;
                _documents.Remove(oldest.Id);
                _keys.Remove(oldest.Key);
            }
            return doc.Id;
        }
    }

    private void Touch(Document doc)
    {
        lock (_gate)
        {
            if (!_documents.ContainsKey(doc.Id)) return;
            if (doc.Link != null) _recent.Remove(doc.Link);
            doc.Link = _recent.AddLast(doc);
        }
    }

    private void SendRegistered(Response res, string id, string theme)
    {
        string query = theme == "dark" || theme == "light" ? "?theme=" + theme : "";
        res.Json(200, new { ok = true, docId = id, url = BaseUrl + "/view/" + id + "/" + query });
    }

    private static Dictionary<string, object> Metadata(Document doc, DateTime modified, long size)
    {
        long milliseconds = (modified.Ticks - 621355968000000000L) / TimeSpan.TicksPerMillisecond;
        return new Dictionary<string, object> {
            { "ok", true }, { "exists", true }, { "filePath", doc.FilePath }, { "fileName", Path.GetFileName(doc.FilePath) },
            { "size", size }, { "etag", milliseconds + "-" + size }
        };
    }

    private static string QueryField(string query, string key)
    {
        foreach (string pair in query.TrimStart('?').Split('&'))
        {
            int split = pair.IndexOf('=');
            if (split >= 0 && WebUtility.UrlDecode(pair.Substring(0, split)) == key)
                return WebUtility.UrlDecode(pair.Substring(split + 1));
        }
        return null;
    }

    private static string Field(Dictionary<string, object> value, string key)
    {
        object field;
        return value.TryGetValue(key, out field) ? field as string : null;
    }

    private static bool ValidStrippedPreflight(Request req)
    {
        if (!string.Equals(req.Header("Access-Control-Request-Method"), "POST", StringComparison.OrdinalIgnoreCase))
            return false;
        string requested = req.Header("Access-Control-Request-Headers");
        if (string.IsNullOrEmpty(requested)) return false;
        foreach (string item in requested.Split(','))
        {
            if (string.Equals(item.Trim(), "x-t3pm-token", StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    private static bool EligibleOrigin(string origin)
    {
        if (origin == "t3code://app" || origin == "t3code-dev://app") return true;
        var match = LocalOrigin.Match(origin ?? "");
        int port;
        return match.Success && (!match.Groups[1].Success || int.TryParse(match.Groups[1].Value, out port) && port > 0 && port <= 65535);
    }

    private bool ValidToken(string supplied)
    {
        if (supplied == null || supplied.Length != Token.Length) return false;
        int difference = 0;
        for (int i = 0; i < Token.Length; i++) difference |= Token[i] ^ supplied[i];
        return difference == 0;
    }

    private static string Hex(int length)
    {
        byte[] bytes = new byte[length];
        using (var rng = new RNGCryptoServiceProvider()) rng.GetBytes(bytes);
        return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
    }

    private static JavaScriptSerializer Serializer()
    {
        return new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    }

    private static string Reason(int status)
    {
        switch (status)
        {
            case 200: return "OK";
            case 204: return "No Content";
            case 302: return "Found";
            case 400: return "Bad Request";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 408: return "Request Timeout";
            case 413: return "Payload Too Large";
            case 417: return "Expectation Failed";
            case 431: return "Request Header Fields Too Large";
            default: return "Internal Server Error";
        }
    }

    private static bool ValidPath(string value)
    {
        if (string.IsNullOrEmpty(value) || Regex.IsMatch(value, @"[\x00-\x1F\x7F]")) return false;
        var parts = value.Split('\\', '/');
        for (int i = DrivePath.IsMatch(value) ? 1 : 0; i < parts.Length; i++)
        {
            string part = parts[i];
            if (part.Length == 0 || part == "." || part == "..") continue;
            if (part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || part.EndsWith(".") ||
                part.EndsWith(" ") || DeviceName.IsMatch(part)) return false;
        }
        return true;
    }

    private static bool AbsolutePath(string value)
    {
        return ValidPath(value) && DrivePath.IsMatch(value);
    }

    private static bool RelativePath(string value)
    {
        return ValidPath(value) && !Path.IsPathRooted(value);
    }

    private static string FullPath(string value)
    {
        try { return Path.GetFullPath(value); }
        catch (ArgumentException) { throw new PreviewError(400, "Invalid path"); }
        catch (NotSupportedException) { throw new PreviewError(400, "Invalid path"); }
        catch (PathTooLongException) { throw new PreviewError(400, "Invalid path"); }
    }

    private static bool Within(string root, string candidate)
    {
        string prefix = root.TrimEnd('\\', '/') + Path.DirectorySeparatorChar;
        return candidate.Equals(root, StringComparison.OrdinalIgnoreCase) || candidate.StartsWith(prefix, StringComparison.OrdinalIgnoreCase);
    }

    private static FileAttributes InspectPath(string candidate, int missingStatus)
    {
        try
        {
            string current = Path.GetPathRoot(candidate);
            FileAttributes result = File.GetAttributes(current);
            foreach (string part in candidate.Substring(current.Length).Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries))
            {
                current = Path.Combine(current, part);
                result = File.GetAttributes(current);
                if ((result & FileAttributes.ReparsePoint) != 0)
                    throw new PreviewError(403, "Linked paths are not supported");
            }
            return result;
        }
        catch (FileNotFoundException) { throw new PreviewError(missingStatus, "File not found"); }
        catch (DirectoryNotFoundException) { throw new PreviewError(missingStatus, "File not found"); }
        catch (UnauthorizedAccessException) { throw new PreviewError(403, "File is unavailable"); }
    }

    private static FileInfo InspectFile(string candidate, string root, int missingStatus)
    {
        if (!Within(root, candidate)) throw new PreviewError(403, "Path is outside the preview root");
        if ((InspectPath(candidate, missingStatus) & (FileAttributes.Directory | FileAttributes.Device)) != 0)
            throw new PreviewError(missingStatus, "File not found");
        var info = new FileInfo(candidate);
        if (!info.Exists) throw new PreviewError(missingStatus, "File not found");
        return info;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern uint GetFinalPathNameByHandle(Microsoft.Win32.SafeHandles.SafeFileHandle handle,
        StringBuilder path, uint capacity, uint flags);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetFileTime(Microsoft.Win32.SafeHandles.SafeFileHandle handle,
        IntPtr creationTime, IntPtr lastAccess, out long lastWrite);

    private static FileStream OpenChecked(string candidate, string root)
    {
        candidate = FullPath(candidate);
        InspectFile(candidate, root, 404);
        FileStream file = null;
        try
        {
            file = new FileStream(candidate, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            var final = new StringBuilder(32768);
            uint length = GetFinalPathNameByHandle(file.SafeFileHandle, final, (uint)final.Capacity, 0);
            if (length == 0 || length >= final.Capacity ||
                !final.ToString().Equals(@"\\?\" + candidate, StringComparison.OrdinalIgnoreCase))
                throw new PreviewError(403, "File changed while opening");
            var result = file;
            file = null;
            return result;
        }
        catch (FileNotFoundException) { throw new PreviewError(404, "File not found"); }
        catch (DirectoryNotFoundException) { throw new PreviewError(404, "File not found"); }
        catch (UnauthorizedAccessException) { throw new PreviewError(403, "File is unavailable"); }
        finally { if (file != null) file.Dispose(); }
    }

    private static void ServeFile(Response res, string path, string root, string type, string csp)
    {
        using (var file = OpenChecked(path, root)) res.File(file, type, csp);
    }

    private static void CheckSize(long length)
    {
        if (length > MaxDocument) throw new PreviewError(413, "Markdown file exceeds 10 MB");
    }

    public void Dispose()
    {
        lock (_gate)
        {
            if (_disposed) return;
            _disposed = true;
            _listener.Stop();
            foreach (var client in _clients) client.Close();
        }
    }
}

/// <summary>Built-in Windows CDP plugin host and hot-reload watcher.</summary>
internal sealed class NativePluginHost
{
    private readonly string _baseDir;
    private readonly int _port;
    private readonly string _expectedExePath;
    private readonly int _expectedPid;
    private readonly int _previewPort;
    private readonly bool _invalidPreviewPort;
    private readonly object _sessionsLock = new object();
    private readonly Dictionary<string, NativeTargetSession> _sessions = new Dictionary<string, NativeTargetSession>();
    private readonly SemaphoreSlim _syncGate = new SemaphoreSlim(1, 1);
    private readonly List<FileSystemWatcher> _watchers = new List<FileSystemWatcher>();
    private readonly object _debounceLock = new object();
    private readonly object _logLock = new object();
    private readonly string _logPath;
    private Timer _debounceTimer;
    private volatile bool _stopping;
    private NativePreviewServer _preview;

    public NativePluginHost(string baseDir, int port, string expectedExePath, int expectedPid, int previewPort, bool invalidPreviewPort)
    {
        _baseDir = baseDir;
        _port = port;
        _expectedExePath = expectedExePath;
        _expectedPid = expectedPid;
        _previewPort = previewPort;
        _invalidPreviewPort = invalidPreviewPort;
        _logPath = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "t3code-plugin-launcher-host.log");
    }

    private void Log(string message)
    {
        try
        {
            lock (_logLock)
            {
                File.AppendAllText(
                    _logPath,
                    DateTime.Now.ToString("HH:mm:ss.fff") + " [port=" + _port + "] " + message + Environment.NewLine,
                    Encoding.UTF8
                );
            }
        }
        catch { }
    }

    private string BuildHostBridgeSnippet()
    {
        var preview = _preview;
        if (preview == null) return "";
        var bridge = new JavaScriptSerializer().Serialize(new { previewBaseUrl = preview.BaseUrl, token = preview.Token, version = 1 });
        return "  window.__t3pmHostBridge = Object.freeze(" + bridge + ");";
    }

    private string BuildBundle()
    {
        var runtimePath = System.IO.Path.Combine(_baseDir, "runtime", "manager.js");
        var pluginsDir = System.IO.Path.Combine(_baseDir, "plugins");
        var sb = new StringBuilder(65536);

        sb.AppendLine("  window.__t3CodePlusMode = \"desktop\";");
        sb.AppendLine("  /* === T3 Code Plugin Launcher Runtime === */");
        sb.AppendLine(File.ReadAllText(runtimePath, Encoding.UTF8));

        if (Directory.Exists(pluginsDir))
        {
            var files = Directory.GetFiles(pluginsDir, "*.js");
            Array.Sort(files, StringComparer.OrdinalIgnoreCase);
            var ser = new JavaScriptSerializer();
            foreach (var file in files)
            {
                var name = System.IO.Path.GetFileName(file);
                if (name.StartsWith("_", StringComparison.Ordinal)) continue;
                var code = File.ReadAllText(file, Encoding.UTF8);
                sb.AppendLine("\n/* === Plugin: " + name + " === */");
                sb.AppendLine("try {");
                sb.AppendLine(code);
                sb.AppendLine("} catch (err) { console.error(\"[T3PM] Failed loading \" + " + ser.Serialize(name) + ", err); }");
            }
        }
        return sb.ToString();
    }

    private List<CdpTargetInfo> FetchEligibleT3Targets(out bool portConflict, out bool endpointReachable)
    {
        portConflict = false;
        endpointReachable = false;

        // 1. Verify TCP listener ownership BEFORE speaking HTTP or WebSocket to the port.
        var ownership = TcpListenerInspector.CheckListenerOwnership(_port, _expectedExePath, _expectedPid);
        if (ownership == ListenerOwnership.NotListening)
        {
            return new List<CdpTargetInfo>();
        }
        if (ownership == ListenerOwnership.ForeignProcess)
        {
            portConflict = true;
            return new List<CdpTargetInfo>();
        }

        // 2. Direct loopback HTTP discovery with redirects disabled.
        var versionJson = TargetEligibility.FetchLoopbackJson("http://127.0.0.1:" + _port + "/json/version", 2000);
        var listJson = TargetEligibility.FetchLoopbackJson("http://127.0.0.1:" + _port + "/json/list", 2000);
        endpointReachable = true;

        var trimmedVer = (versionJson ?? "").TrimStart();
        var trimmedList = (listJson ?? "").TrimStart();
        if (!trimmedVer.StartsWith("{", StringComparison.Ordinal) || !trimmedList.StartsWith("[", StringComparison.Ordinal))
        {
            portConflict = true;
            return new List<CdpTargetInfo>();
        }

        var ser = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
        var verObj = ser.DeserializeObject(trimmedVer) as Dictionary<string, object>;
        var listObj = ser.DeserializeObject(trimmedList) as object[];

        if (verObj == null || listObj == null || !TargetEligibility.IsValidCdpVersionObject(verObj, _port))
        {
            portConflict = true;
            return new List<CdpTargetInfo>();
        }

        var results = new List<CdpTargetInfo>();
        if (listObj != null)
        {
            foreach (var item in listObj)
            {
                var d = item as Dictionary<string, object>;
                if (d == null) continue;
                var type = d.ContainsKey("type") ? Convert.ToString(d["type"]) : "";
                if (!string.Equals(type, "page", StringComparison.OrdinalIgnoreCase)) continue;
                var wsUrl = d.ContainsKey("webSocketDebuggerUrl") ? Convert.ToString(d["webSocketDebuggerUrl"]) : "";
                var url = d.ContainsKey("url") ? Convert.ToString(d["url"]) : "";
                var title = d.ContainsKey("title") ? Convert.ToString(d["title"]) : "";
                var id = d.ContainsKey("id") ? Convert.ToString(d["id"]) : "";

                if (string.IsNullOrEmpty(id)) continue;
                if (!TargetEligibility.IsSafeLoopbackWsUrl(wsUrl, _port)) continue;
                if (url.StartsWith("devtools://", StringComparison.OrdinalIgnoreCase) ||
                    url.StartsWith("chrome-extension://", StringComparison.OrdinalIgnoreCase)) continue;

                // Validate each target individually so mixed target lists never attach to external/non-T3 pages.
                if (!TargetEligibility.IsEligibleT3Target(title, url)) continue;

                results.Add(new CdpTargetInfo { Id = id, Title = title, Url = url, WsUrl = wsUrl });
            }
        }

        return results;
    }

    private void OnSessionMainFrameNavigated(string targetId, string frameUrl, string pinnedOriginKey)
    {
        if (_stopping) return;
        if (string.IsNullOrEmpty(pinnedOriginKey) || !TargetEligibility.MatchesPinnedOrigin(frameUrl, pinnedOriginKey))
        {
            // Immediately detach & remove document-start script when a tab navigates to ANY other origin (including another localhost app).
            Task.Run(async () =>
            {
                await _syncGate.WaitAsync();
                try
                {
                    NativeTargetSession session = null;
                    lock (_sessionsLock)
                    {
                        if (_sessions.TryGetValue(targetId, out session))
                        {
                            _sessions.Remove(targetId);
                        }
                    }
                    if (session != null)
                    {
                        try { await session.ClearRegisteredScriptAsync(); } catch { }
                        session.Dispose();
                    }
                }
                finally
                {
                    _syncGate.Release();
                }
            });
        }
        else
        {
            // Re-verify target eligibility on in-origin main-frame navigation.
            Task.Run(async () =>
            {
                try { await SyncTargetsAsync(false); } catch { }
            });
        }
    }

    private async Task<int> SyncTargetsAsync(bool forceReapplyExisting)
    {
        await _syncGate.WaitAsync();
        try
        {
            bool conflict;
            bool reachable;
            var eligibleTargets = FetchEligibleT3Targets(out conflict, out reachable);
            if (conflict) throw new InvalidOperationException("PORT_CONFLICT");
            if (!reachable) throw new InvalidOperationException("ENDPOINT_UNREACHABLE");

            var eligibleIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (var t in eligibleTargets) eligibleIds.Add(t.Id);

            // Detach any cached session whose target closed or navigated to an ineligible page.
            var staleSessions = new List<NativeTargetSession>();
            lock (_sessionsLock)
            {
                var toRemove = new List<string>();
                foreach (var kv in _sessions)
                {
                    if (!eligibleIds.Contains(kv.Key) || kv.Value.IsClosed)
                    {
                        toRemove.Add(kv.Key);
                        staleSessions.Add(kv.Value);
                    }
                }
                foreach (var k in toRemove) _sessions.Remove(k);
            }
            foreach (var stale in staleSessions)
            {
                try { await stale.ClearRegisteredScriptAsync(); } catch { }
                try { stale.Dispose(); } catch { }
            }

            if (eligibleTargets.Count == 0) return 0;

            var source = BuildBundle();
            var hostBridgeSnippet = BuildHostBridgeSnippet();
            int injected = 0;

            foreach (var target in eligibleTargets)
            {
                NativeTargetSession session = null;
                bool isNew;
                lock (_sessionsLock)
                {
                    _sessions.TryGetValue(target.Id, out session);
                    isNew = (session == null || session.IsClosed);
                }

                if (isNew)
                {
                    session = new NativeTargetSession(
                        target,
                        id => { lock (_sessionsLock) { _sessions.Remove(id); } },
                        OnSessionMainFrameNavigated
                    );
                    try
                    {
                        await session.ConnectAsync();
                        lock (_sessionsLock) { _sessions[target.Id] = session; }
                    }
                    catch
                    {
                        session.Dispose();
                        continue;
                    }
                }

                if (isNew || forceReapplyExisting || session.NeedsReapply(target.Url, !string.IsNullOrEmpty(hostBridgeSnippet)))
                {
                    try
                    {
                        if (await session.ApplyBundleAsync(source, target, hostBridgeSnippet))
                        {
                            injected++;
                            Log("Injected target " + target.Id + " (" + target.Url + ")");
                        }
                        else
                        {
                            // Never cache a skipped/ineligible session so external->eligible navigation attaches later.
                            Log("Skipped ineligible live target " + target.Id + " (" + target.Url + ")");
                            lock (_sessionsLock) { _sessions.Remove(target.Id); }
                            session.Dispose();
                        }
                    }
                    catch (Exception ex)
                    {
                        Log("Inject error on target " + target.Id + ": " + ex.Message);
                        lock (_sessionsLock) { _sessions.Remove(target.Id); }
                        session.Dispose();
                    }
                }
            }
            return injected;
        }
        finally
        {
            _syncGate.Release();
        }
    }

    private void SetupWatchers()
    {
        var dirs = new[]
        {
            System.IO.Path.Combine(_baseDir, "plugins"),
            System.IO.Path.Combine(_baseDir, "runtime")
        };

        FileSystemEventHandler onChanged = (s, e) => ScheduleReload();
        RenamedEventHandler onRenamed = (s, e) => ScheduleReload();

        foreach (var dir in dirs)
        {
            if (!Directory.Exists(dir)) continue;
            try
            {
                var fsw = new FileSystemWatcher(dir)
                {
                    IncludeSubdirectories = false,
                    NotifyFilter = NotifyFilters.FileName | NotifyFilters.LastWrite | NotifyFilters.Size,
                    EnableRaisingEvents = true
                };
                fsw.Changed += onChanged;
                fsw.Created += onChanged;
                fsw.Deleted += onChanged;
                fsw.Renamed += onRenamed;
                _watchers.Add(fsw);
            }
            catch { }
        }
    }

    private void ScheduleReload()
    {
        lock (_debounceLock)
        {
            if (_stopping) return;
            if (_debounceTimer == null)
            {
                _debounceTimer = new Timer(_ =>
                {
                    if (_stopping) return;
                    try { SyncTargetsAsync(true).GetAwaiter().GetResult(); } catch { }
                }, null, 280, Timeout.Infinite);
            }
            else
            {
                _debounceTimer.Change(280, Timeout.Infinite);
            }
        }
    }

    public int Run()
    {
        using (var hostMutex = new Mutex(false, "Local\\T3PluginHost_" + _port))
        {
            bool acquired = false;
            try
            {
                acquired = hostMutex.WaitOne(0, false);
            }
            catch (AbandonedMutexException)
            {
                acquired = true;
            }
            if (!acquired) return 0; // Another host instance already manages this port.

            try
            {
                try { File.WriteAllText(_logPath, "", Encoding.UTF8); } catch { }
                Log("Host started (baseDir=" + _baseDir + ", expectedExe=" + (_expectedExePath ?? "") + ")");
                if (_invalidPreviewPort) Log("Invalid preview port. Using an ephemeral port.");
                try { _preview = new NativePreviewServer(_baseDir, _previewPort); }
                catch (SocketException ex)
                {
                    Log("Preview port " + _previewPort + " unavailable (" + ex.Message + "); retrying ephemeral port.");
                    if (_previewPort != 0)
                    {
                        try { _preview = new NativePreviewServer(_baseDir, 0); }
                        catch (SocketException retryEx)
                        {
                            Log("Markdown preview disabled; continuing with CDP plugins: " + retryEx.Message);
                        }
                    }
                    else
                    {
                        Log("Markdown preview disabled; continuing with CDP plugins.");
                    }
                }

                // Initial rapid attach window (up to 25 seconds, 80ms polling).
                var deadline = DateTime.UtcNow.AddSeconds(25);
                bool everReachedEndpoint = false;
                while (!_stopping && DateTime.UtcNow < deadline)
                {
                    try
                    {
                        int injected = SyncTargetsAsync(true).GetAwaiter().GetResult();
                        everReachedEndpoint = true;
                        if (injected > 0) break;
                    }
                    catch (InvalidOperationException ex)
                    {
                        if (ex.Message == "PORT_CONFLICT")
                        {
                            Log("Exiting with PORT_CONFLICT (2)");
                            return 2;
                        }
                    }
                    catch { }
                    Thread.Sleep(80);
                }

                if (!everReachedEndpoint)
                {
                    Log("Timed out waiting for T3 Code CDP endpoint (exit 1)");
                    return 1;
                }

                SetupWatchers();

                // Poll for newly opened windows or external->eligible navigations; exit cleanly when T3 shuts down.
                int consecutiveFailures = 0;
                while (!_stopping)
                {
                    Thread.Sleep(900);
                    try
                    {
                        SyncTargetsAsync(false).GetAwaiter().GetResult();
                        consecutiveFailures = 0;
                    }
                    catch (InvalidOperationException ex)
                    {
                        if (ex.Message == "PORT_CONFLICT") return 2;
                        consecutiveFailures++;
                        int openCount;
                        lock (_sessionsLock) { openCount = _sessions.Count; }
                        if (consecutiveFailures >= 4 && openCount == 0)
                        {
                            break;
                        }
                    }
                    catch
                    {
                        consecutiveFailures++;
                        int openCount;
                        lock (_sessionsLock) { openCount = _sessions.Count; }
                        if (consecutiveFailures >= 4 && openCount == 0)
                        {
                            break;
                        }
                    }
                }
                return 0;
            }
            finally
            {
                lock (_debounceLock)
                {
                    _stopping = true;
                    if (_debounceTimer != null)
                    {
                        _debounceTimer.Dispose();
                        _debounceTimer = null;
                    }
                }
                foreach (var w in _watchers) { try { w.Dispose(); } catch { } }
                if (_preview != null) _preview.Dispose();
                lock (_sessionsLock)
                {
                    foreach (var s in _sessions.Values) { try { s.Dispose(); } catch { } }
                    _sessions.Clear();
                }
                try { hostMutex.ReleaseMutex(); } catch { }
            }
        }
    }
}

internal static class Program
{
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("shcore.dll")]
    private static extern int SetProcessDpiAwareness(int awareness);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    private const int SW_RESTORE = 9;

    private static void EnablePerMonitorHighDpi()
    {
        try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { }
        try { SetProcessDpiAwareness(2); return; } catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    private static void ShowError(string message)
    {
        MessageBox.Show(message, "T3 Plugin Launcher", MessageBoxButton.OK, MessageBoxImage.Warning);
    }

    private static Dictionary<string, object> LoadConfig(string baseDir, out string configError)
    {
        configError = null;
        var cfgPath = System.IO.Path.Combine(baseDir, "t3-plugin-launcher.config.json");
        if (!File.Exists(cfgPath)) return null;
        try
        {
            var serializer = new JavaScriptSerializer();
            var parsed = serializer.DeserializeObject(File.ReadAllText(cfgPath)) as Dictionary<string, object>;
            if (parsed == null)
            {
                configError = "t3-plugin-launcher.config.json 格式无效，根节点必须是 JSON 对象。";
            }
            return parsed;
        }
        catch (Exception ex)
        {
            configError = "无法解析 t3-plugin-launcher.config.json：\n" + ex.Message;
            return null;
        }
    }

    private static int ResolvePort(Dictionary<string, object> config, out bool isExplicit, out string portError)
    {
        isExplicit = false;
        portError = null;
        var envPort = Environment.GetEnvironmentVariable("T3_PLUGIN_PORT");
        if (string.IsNullOrEmpty(envPort)) envPort = Environment.GetEnvironmentVariable("T3_PLUS_PORT");
        if (!string.IsNullOrEmpty(envPort))
        {
            int parsed;
            if (!int.TryParse(envPort, out parsed) || parsed < 1 || parsed > 65535)
            {
                portError = "环境变量 T3_PLUGIN_PORT 无效（应为 1–65535 的整数）：" + envPort;
                return -1;
            }
            isExplicit = true;
            return parsed;
        }
        if (config != null && config.ContainsKey("port") && config["port"] != null)
        {
            int parsed;
            if (!int.TryParse(Convert.ToString(config["port"]), out parsed) || parsed < 1 || parsed > 65535)
            {
                portError = "t3-plugin-launcher.config.json 中的 port 无效（应为 1–65535 的整数）。";
                return -1;
            }
            isExplicit = true;
            return parsed;
        }
        return 9229;
    }

    private static int ResolvePreviewPort(Dictionary<string, object> config, out bool invalid)
    {
        string value = Environment.GetEnvironmentVariable("T3_PREVIEW_PORT");
        object configured;
        if (string.IsNullOrEmpty(value) && config != null && config.TryGetValue("previewPort", out configured) && configured != null)
            value = Convert.ToString(configured, System.Globalization.CultureInfo.InvariantCulture);
        invalid = false;
        if (string.IsNullOrEmpty(value)) return 0;
        int port;
        if (Regex.IsMatch(value.Trim(), @"\A[0-9]+\z") && int.TryParse(value, out port) && port <= 65535)
            return port;
        invalid = true;
        return 0;
    }

    private static int FindExistingT3CdpPort(int preferredPort, string expectedExePath)
    {
        // Query the TCP table directly for every port owned by the running T3 Code executable
        // so both preferred-range and OS-assigned ephemeral fallback ports are discovered instantaneously.
        var ownedPorts = TcpListenerInspector.GetListeningPortsForExecutable(expectedExePath);
        if (ownedPorts.Contains(preferredPort) && ProbeCdpEndpoint(preferredPort, expectedExePath) == EndpointProbeResult.T3Ready)
        {
            return preferredPort;
        }
        foreach (int p in ownedPorts)
        {
            if (p == preferredPort) continue;
            if (ProbeCdpEndpoint(p, expectedExePath) == EndpointProbeResult.T3Ready)
            {
                return p;
            }
        }
        return -1;
    }

    private static string ResolveT3Executable(string baseDir, Dictionary<string, object> config, out string exeError)
    {
        exeError = null;
        var envExe = Environment.GetEnvironmentVariable("T3_CODE_EXE");
        if (!string.IsNullOrEmpty(envExe))
        {
            var resolvedEnv = System.IO.Path.IsPathRooted(envExe)
                ? envExe
                : System.IO.Path.GetFullPath(System.IO.Path.Combine(baseDir, envExe));
            if (File.Exists(resolvedEnv)) return resolvedEnv;
            exeError = "环境变量 T3_CODE_EXE 指向的文件不存在：\n" + resolvedEnv;
            return null;
        }

        if (config != null && config.ContainsKey("exePath") && config["exePath"] != null)
        {
            var raw = Convert.ToString(config["exePath"]).Trim();
            if (!string.IsNullOrEmpty(raw))
            {
                var resolvedCfg = System.IO.Path.IsPathRooted(raw)
                    ? raw
                    : System.IO.Path.GetFullPath(System.IO.Path.Combine(baseDir, raw));
                if (File.Exists(resolvedCfg)) return resolvedCfg;
                exeError = "t3-plugin-launcher.config.json 中的 exePath 不存在：\n" + resolvedCfg;
                return null;
            }
        }

        var localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        var candidates = new[]
        {
            System.IO.Path.Combine(localApp, "Programs", "t3code", "T3 Code (Beta).exe"),
            System.IO.Path.Combine(localApp, "Programs", "t3code", "T3 Code.exe"),
            System.IO.Path.Combine(progFiles, "t3code", "T3 Code (Beta).exe"),
            System.IO.Path.Combine(progFiles, "t3code", "T3 Code.exe")
        };
        foreach (var path in candidates)
        {
            if (File.Exists(path)) return path;
        }
        exeError = "未检测到 T3 Code 桌面端安装路径。\n可在环境变量 T3_CODE_EXE 或 t3-plugin-launcher.config.json 中配置 exePath。";
        return null;
    }

    private static EndpointProbeResult ProbeCdpEndpoint(int port, string expectedExePath)
    {
        // 1. Verify TCP listener ownership before making any HTTP call.
        var ownership = TcpListenerInspector.CheckListenerOwnership(port, expectedExePath, 0);
        if (ownership == ListenerOwnership.NotListening) return EndpointProbeResult.NotListening;
        if (ownership == ListenerOwnership.ForeignProcess) return EndpointProbeResult.PortConflict;

        try
        {
            var body = TargetEligibility.FetchLoopbackJson("http://127.0.0.1:" + port + "/json/version", 700);
            var trimmed = (body ?? "").TrimStart();
            if (!trimmed.StartsWith("{", StringComparison.Ordinal))
            {
                // Reject HTML SPA fallbacks (such as T3 Code's own local web server on port 3773).
                return EndpointProbeResult.PortConflict;
            }
            var ser = new JavaScriptSerializer { MaxJsonLength = 2 * 1024 * 1024 };
            var verObj = ser.DeserializeObject(trimmed) as Dictionary<string, object>;
            return TargetEligibility.IsValidCdpVersionObject(verObj, port)
                ? EndpointProbeResult.T3Ready
                : EndpointProbeResult.PortConflict;
        }
        catch
        {
            return EndpointProbeResult.PortConflict;
        }
    }

    private static List<Process> FindRunningTargetProcesses(string targetExePath)
    {
        var matches = new List<Process>();
        var selfId = Process.GetCurrentProcess().Id;
        var fullTarget = string.IsNullOrEmpty(targetExePath) ? null : System.IO.Path.GetFullPath(targetExePath);
        var expectedName = string.IsNullOrEmpty(targetExePath)
            ? null
            : System.IO.Path.GetFileNameWithoutExtension(targetExePath);

        foreach (var p in Process.GetProcesses())
        {
            bool keep = false;
            try
            {
                if (p.Id == selfId) continue;
                string procPath = TcpListenerInspector.TryGetProcessImagePath(p.Id);

                if (!string.IsNullOrEmpty(procPath) && !string.IsNullOrEmpty(fullTarget))
                {
                    if (string.Equals(System.IO.Path.GetFullPath(procPath), fullTarget, StringComparison.OrdinalIgnoreCase))
                    {
                        matches.Add(p);
                        keep = true;
                    }
                    continue;
                }

                var name = p.ProcessName;
                if ((!string.IsNullOrEmpty(expectedName) && string.Equals(name, expectedName, StringComparison.OrdinalIgnoreCase)) ||
                    string.Equals(name, "T3 Code (Beta)", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(name, "T3 Code", StringComparison.OrdinalIgnoreCase))
                {
                    matches.Add(p);
                    keep = true;
                }
            }
            catch { }
            finally
            {
                if (!keep)
                {
                    try { p.Dispose(); } catch { }
                }
            }
        }
        return matches;
    }

    private static void DisposeProcessList(List<Process> list)
    {
        if (list == null) return;
        foreach (var p in list)
        {
            try { p.Dispose(); } catch { }
        }
    }

    private static void FocusExistingTargetWindow(string targetExePath)
    {
        var targets = FindRunningTargetProcesses(targetExePath);
        try
        {
            foreach (var p in targets)
            {
                try
                {
                    if (p.MainWindowHandle != IntPtr.Zero)
                    {
                        ShowWindow(p.MainWindowHandle, SW_RESTORE);
                        SetForegroundWindow(p.MainWindowHandle);
                        return;
                    }
                }
                catch { }
            }
        }
        finally
        {
            DisposeProcessList(targets);
        }
    }

    private static bool CloseTargetProcessesSafely(string targetExePath)
    {
        // Step 1: Gracefully close GUI main window(s) first so Electron tears down its own subprocesses & sockets cleanly.
        var initial = FindRunningTargetProcesses(targetExePath);
        try
        {
            bool signaledWindow = false;
            foreach (var p in initial)
            {
                try
                {
                    if (!p.HasExited && p.MainWindowHandle != IntPtr.Zero)
                    {
                        if (p.CloseMainWindow()) signaledWindow = true;
                    }
                }
                catch { }
            }
            if (signaledWindow)
            {
                for (int i = 0; i < 15; i++)
                {
                    var check = FindRunningTargetProcesses(targetExePath);
                    int count = check.Count;
                    DisposeProcessList(check);
                    if (count == 0) return true;
                    Thread.Sleep(200);
                }
            }
        }
        finally
        {
            DisposeProcessList(initial);
        }

        // Step 2: Force-close any remaining processes that stayed in the tray or hung.
        var stragglers = FindRunningTargetProcesses(targetExePath);
        try
        {
            foreach (var p in stragglers)
            {
                try
                {
                    if (!p.HasExited)
                    {
                        p.Kill();
                        p.WaitForExit(2000);
                    }
                }
                catch { }
            }
        }
        finally
        {
            DisposeProcessList(stragglers);
        }

        for (int i = 0; i < 12; i++)
        {
            var remaining = FindRunningTargetProcesses(targetExePath);
            int count = remaining.Count;
            DisposeProcessList(remaining);
            if (count == 0) return true;
            Thread.Sleep(200);
        }
        return false;
    }

    private static string QuoteArg(string value)
    {
        if (string.IsNullOrEmpty(value)) return "\"\"";
        return "\"" + value.Replace("\"", "\\\"") + "\"";
    }

    private static void LogLauncher(string message)
    {
        try
        {
            var path = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "t3code-plugin-launcher.log");
            File.AppendAllText(path, DateTime.Now.ToString("HH:mm:ss.fff") + " " + message + Environment.NewLine, Encoding.UTF8);
        }
        catch { }
    }

    private static void LaunchBuiltInHostAndT3(string baseDir, string t3ExePath, int port, bool alreadyListening)
    {
        LogLauncher("LaunchBuiltInHostAndT3 port=" + port + " alreadyListening=" + alreadyListening + " t3Exe=" + t3ExePath);
        // Spawn self in silent --host mode (uses built-in .NET ClientWebSocket — zero Node.js required).
        var selfExe = Process.GetCurrentProcess().MainModule.FileName;
        var hostArgs = "--host --port " + port + " --t3-exe " + QuoteArg(t3ExePath);
        using (Process.Start(new ProcessStartInfo
        {
            FileName = selfExe,
            Arguments = hostArgs,
            WorkingDirectory = baseDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        })) { }

        if (alreadyListening)
        {
            FocusExistingTargetWindow(t3ExePath);
            return;
        }

        using (var t3Proc = Process.Start(new ProcessStartInfo
        {
            FileName = t3ExePath,
            Arguments = "--remote-debugging-port=" + port,
            UseShellExecute = false
        }))
        {
            // Keep launchMutex held briefly until CDP comes online (or up to 5s) so rapid double-clicks
            // cannot mistake the freshly started T3 instance for a conflicting non-CDP instance.
            var deadline = DateTime.UtcNow.AddSeconds(5);
            while (DateTime.UtcNow < deadline)
            {
                if (ProbeCdpEndpoint(port, t3ExePath) == EndpointProbeResult.T3Ready) break;
                if (t3Proc != null && t3Proc.HasExited) break;
                Thread.Sleep(150);
            }
        }
    }

    [STAThread]
    private static void Main(string[] args)
    {
        var baseDir = AppDomain.CurrentDomain.BaseDirectory;

        // Background native CDP host mode: `T3 Plugin Launcher.exe --host --port 9229 [--t3-exe <path>] [--expected-pid <pid>]`
        bool isHostMode = false;
        int cliPort = 0;
        string cliT3Exe = null;
        int cliExpectedPid = 0;

        for (int i = 0; i < args.Length; i++)
        {
            if (string.Equals(args[i], "--host", StringComparison.OrdinalIgnoreCase))
            {
                isHostMode = true;
            }
            else if (string.Equals(args[i], "--port", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                int.TryParse(args[++i], out cliPort);
            }
            else if (string.Equals(args[i], "--t3-exe", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                cliT3Exe = args[++i];
            }
            else if (string.Equals(args[i], "--expected-pid", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                int.TryParse(args[++i], out cliExpectedPid);
            }
        }

        if (isHostMode)
        {
            string ignoredCfgErr;
            var hostCfg = LoadConfig(baseDir, out ignoredCfgErr);
            bool ignoredExplicit;
            string ignoredPortErr;
            int hostPort = (cliPort >= 1 && cliPort <= 65535) ? cliPort : ResolvePort(hostCfg, out ignoredExplicit, out ignoredPortErr);
            if (hostPort < 1 || hostPort > 65535) hostPort = 9229;

            string expectedExe = cliT3Exe;
            if (string.IsNullOrEmpty(expectedExe))
            {
                string ignoredExeErr;
                expectedExe = ResolveT3Executable(baseDir, hostCfg, out ignoredExeErr);
            }

            bool invalidPreviewPort;
            int previewPort = ResolvePreviewPort(hostCfg, out invalidPreviewPort);
            var host = new NativePluginHost(baseDir, hostPort, expectedExe, cliExpectedPid, previewPort, invalidPreviewPort);
            Environment.ExitCode = host.Run();
            return;
        }

        EnablePerMonitorHighDpi();

        string cfgErr;
        var config = LoadConfig(baseDir, out cfgErr);
        if (cfgErr != null)
        {
            ShowError(cfgErr);
            return;
        }

        bool isExplicitPort;
        string portErr;
        var preferredPort = ResolvePort(config, out isExplicitPort, out portErr);
        if (portErr != null)
        {
            ShowError(portErr);
            return;
        }

        var mutexName = isExplicitPort ? ("Local\\T3PluginLauncher_" + preferredPort) : "Local\\T3PluginLauncher_Auto";
        using (var launchMutex = new Mutex(false, mutexName))
        {
            bool acquired = false;
            try
            {
                acquired = launchMutex.WaitOne(0, false);
            }
            catch (AbandonedMutexException)
            {
                acquired = true;
            }
            if (!acquired) return;

            try
            {
                var runtimePath = System.IO.Path.Combine(baseDir, "runtime", "manager.js");
                if (!File.Exists(runtimePath))
                {
                    ShowError("插件包文件不完整（缺少 runtime/manager.js）。\n请使用安装器重新安装或确认已解压完整目录，不要单独移动 T3 Plugin Launcher.exe。");
                    return;
                }

                string exeErr;
                var t3ExePath = ResolveT3Executable(baseDir, config, out exeErr);
                if (exeErr != null)
                {
                    ShowError(exeErr);
                    return;
                }

                int port = preferredPort;
                EndpointProbeResult probe;
                if (isExplicitPort)
                {
                    probe = ProbeCdpEndpoint(port, t3ExePath);
                    if (probe == EndpointProbeResult.PortConflict)
                    {
                        ShowError("端口 " + port + " 已被其他程序（非 T3 Code）占用。\n请在 t3-plugin-launcher.config.json 或环境变量 T3_PLUGIN_PORT 中更换一个空闲端口。");
                        return;
                    }
                }
                else
                {
                    // Auto mode: attach to an existing CDP-enabled T3 Code if found in 9229..9244;
                    // otherwise pick a genuinely free loopback port (immune to zombie or busy port 9229!).
                    int existingPort = FindExistingT3CdpPort(preferredPort, t3ExePath);
                    if (existingPort > 0)
                    {
                        port = existingPort;
                        probe = EndpointProbeResult.T3Ready;
                    }
                    else
                    {
                        probe = EndpointProbeResult.NotListening;
                        port = TcpListenerInspector.FindFreeLoopbackPort(preferredPort);
                    }
                }

                var logoPath = System.IO.Path.Combine(baseDir, "assets", "icon.png");

                var runningTargets = probe == EndpointProbeResult.NotListening
                    ? FindRunningTargetProcesses(t3ExePath)
                    : null;
                bool hasRunningNonCdpT3 = runningTargets != null && runningTargets.Count > 0;
                DisposeProcessList(runningTargets);

                if (hasRunningNonCdpT3)
                {
                    var app = new Application();
                    app.Run(new ConflictDialogWindow(logoPath, () =>
                    {
                        if (!CloseTargetProcessesSafely(t3ExePath))
                        {
                            MessageBox.Show("未能完全关闭原版 T3 Code，请手动退出托盘图标后再试。", "T3 Plugin Launcher", MessageBoxButton.OK, MessageBoxImage.Warning);
                            return;
                        }
                        int launchPort = isExplicitPort ? port : TcpListenerInspector.FindFreeLoopbackPort(preferredPort);
                        LaunchBuiltInHostAndT3(baseDir, t3ExePath, launchPort, false);
                    }));
                    return;
                }

                LaunchBuiltInHostAndT3(baseDir, t3ExePath, port, probe == EndpointProbeResult.T3Ready);
            }
            catch (Exception ex)
            {
                ShowError("启动失败：\n" + ex.Message);
            }
            finally
            {
                try { launchMutex.ReleaseMutex(); } catch { }
            }
        }
    }
}
