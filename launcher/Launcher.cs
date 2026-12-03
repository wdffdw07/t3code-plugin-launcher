using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Threading;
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

internal static class Program
{
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("shcore.dll")]
    private static extern int SetProcessDpiAwareness(int awareness);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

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

    private static int ResolvePort(Dictionary<string, object> config, out string portError)
    {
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
            return parsed;
        }
        return 9229;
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

    private static bool ValidateNode22(out string nodeError)
    {
        nodeError = null;
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "node.exe",
                Arguments = "-v",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            };
            using (var proc = Process.Start(psi))
            {
                if (proc == null)
                {
                    nodeError = "无法启动 node.exe，请先安装 Node.js >= 22。";
                    return false;
                }
                var output = proc.StandardOutput.ReadToEnd().Trim();
                if (!proc.WaitForExit(3000) || proc.ExitCode != 0)
                {
                    nodeError = "检测 Node.js 版本失败，请确认已正确安装 Node.js >= 22。";
                    return false;
                }
                var trimmed = output.StartsWith("v", StringComparison.OrdinalIgnoreCase) ? output.Substring(1) : output;
                var parts = trimmed.Split('.');
                int major;
                if (parts.Length == 0 || !int.TryParse(parts[0], out major) || major < 22)
                {
                    nodeError = "当前 Node.js 版本为 " + output + "，T3 Plugin Launcher 需要 Node.js >= 22（内置原生 WebSocket）。";
                    return false;
                }
                return true;
            }
        }
        catch
        {
            nodeError = "未找到 node.exe（Node.js）。请先安装 Node.js >= 22 并确保 node 在 PATH 中。";
            return false;
        }
    }

    private static EndpointProbeResult ProbeCdpEndpoint(int port)
    {
        try
        {
            var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/json/version");
            req.Timeout = 700;
            using (var resp = (HttpWebResponse)req.GetResponse())
            using (var reader = new StreamReader(resp.GetResponseStream()))
            {
                if (resp.StatusCode != HttpStatusCode.OK) return EndpointProbeResult.NotListening;
                var body = reader.ReadToEnd();
                if (body.IndexOf("Electron", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    body.IndexOf("T3 Code", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    return EndpointProbeResult.T3Ready;
                }
                return EndpointProbeResult.PortConflict;
            }
        }
        catch
        {
            return EndpointProbeResult.NotListening;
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
            try
            {
                if (p.Id == selfId) continue;
                string procPath = null;
                try { procPath = p.MainModule.FileName; } catch { }

                if (!string.IsNullOrEmpty(procPath) && !string.IsNullOrEmpty(fullTarget))
                {
                    if (string.Equals(System.IO.Path.GetFullPath(procPath), fullTarget, StringComparison.OrdinalIgnoreCase))
                    {
                        matches.Add(p);
                    }
                    continue;
                }

                // Fallback when MainModule is inaccessible: exact process name match only.
                var name = p.ProcessName;
                if ((!string.IsNullOrEmpty(expectedName) && string.Equals(name, expectedName, StringComparison.OrdinalIgnoreCase)) ||
                    string.Equals(name, "T3 Code (Beta)", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(name, "T3 Code", StringComparison.OrdinalIgnoreCase))
                {
                    matches.Add(p);
                }
            }
            catch { }
        }
        return matches;
    }

    private static bool CloseTargetProcessesSafely(string targetExePath)
    {
        var targets = FindRunningTargetProcesses(targetExePath);
        foreach (var p in targets)
        {
            try
            {
                if (!p.HasExited)
                {
                    if (!p.CloseMainWindow() || !p.WaitForExit(2500))
                    {
                        p.Kill();
                        p.WaitForExit(2000);
                    }
                }
            }
            catch { }
        }

        // Verify all target processes actually exited before relaunching.
        for (int i = 0; i < 12; i++)
        {
            if (FindRunningTargetProcesses(targetExePath).Count == 0) return true;
            Thread.Sleep(200);
        }
        return false;
    }

    private static void LaunchHostAndT3(string baseDir, string hostPath, string t3ExePath, int port, bool alreadyListening)
    {
        // Start CDP host FIRST (host.mjs enforces an atomic per-port lock so duplicate watchers never accumulate).
        Process.Start(new ProcessStartInfo
        {
            FileName = "node.exe",
            Arguments = "\"" + hostPath + "\" --port " + port + " --watch",
            WorkingDirectory = baseDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        });

        if (!alreadyListening)
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = t3ExePath,
                Arguments = "--remote-debugging-port=" + port,
                UseShellExecute = false
            });
        }
    }

    [STAThread]
    private static void Main()
    {
        EnablePerMonitorHighDpi();

        var baseDir = AppDomain.CurrentDomain.BaseDirectory;
        string cfgErr;
        var config = LoadConfig(baseDir, out cfgErr);
        if (cfgErr != null)
        {
            ShowError(cfgErr);
            return;
        }

        string portErr;
        var port = ResolvePort(config, out portErr);
        if (portErr != null)
        {
            ShowError(portErr);
            return;
        }

        // Serialize repeated clicks on the same user + port with a named OS mutex.
        bool createdNew;
        using (var launchMutex = new Mutex(true, "Local\\T3PluginLauncher_" + port, out createdNew))
        {
            if (!createdNew)
            {
                // Another launcher instance is already handling launch/restart for this port.
                return;
            }

            try
            {
                // Pre-flight validate EVERY prerequisite BEFORE closing any running T3 instance!
                var hostPath = System.IO.Path.Combine(baseDir, "host", "host.mjs");
                var runtimePath = System.IO.Path.Combine(baseDir, "runtime", "manager.js");
                if (!File.Exists(hostPath) || !File.Exists(runtimePath))
                {
                    ShowError("插件包文件不完整（缺少 host/host.mjs 或 runtime/manager.js）。\n请确认已解压完整目录，不要单独移动 T3 Plugin Launcher.exe。");
                    return;
                }

                string nodeErr;
                if (!ValidateNode22(out nodeErr))
                {
                    ShowError(nodeErr);
                    return;
                }

                string exeErr;
                var t3ExePath = ResolveT3Executable(baseDir, config, out exeErr);
                if (exeErr != null)
                {
                    ShowError(exeErr);
                    return;
                }

                var probe = ProbeCdpEndpoint(port);
                if (probe == EndpointProbeResult.PortConflict)
                {
                    ShowError("端口 " + port + " 已被其他程序（非 T3 Code）占用。\n请在 t3-plugin-launcher.config.json 或环境变量 T3_PLUGIN_PORT 中更换一个空闲端口。");
                    return;
                }

                var logoPath = System.IO.Path.Combine(baseDir, "assets", "icon.png");

                if (probe == EndpointProbeResult.NotListening && FindRunningTargetProcesses(t3ExePath).Count > 0)
                {
                    var app = new Application();
                    app.Run(new ConflictDialogWindow(logoPath, () =>
                    {
                        if (!CloseTargetProcessesSafely(t3ExePath))
                        {
                            MessageBox.Show("未能完全关闭原版 T3 Code，请手动退出托盘图标后再试。", "T3 Plugin Launcher", MessageBoxButton.OK, MessageBoxImage.Warning);
                            return;
                        }
                        LaunchHostAndT3(baseDir, hostPath, t3ExePath, port, false);
                    }));
                    return;
                }

                LaunchHostAndT3(baseDir, hostPath, t3ExePath, port, probe == EndpointProbeResult.T3Ready);
            }
            catch (Exception ex)
            {
                ShowError("启动失败：\n" + ex.Message);
            }
        }
    }
}
