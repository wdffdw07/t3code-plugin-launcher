using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using Microsoft.Win32;

internal static class SetupConfig
{
    public const string AppName = "T3 Code Plugin Launcher";
    public const string AppVersion = "1.1.0";
    public const string Publisher = "wdffdw07";
    public const string UninstallRegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\T3CodePluginLauncher";
    public const string ShortcutName = "T3 Plugin Launcher.lnk";
    public const string LauncherExeName = "T3 Plugin Launcher.exe";
    public const string UninstallerExeName = "Uninstall.exe";
    public const string ManifestFileName = ".t3-plugin-launcher-manifest.json";
    public const string UninstallMarkerPrefix = ".t3-uninstalling-";
    public const string ConfigFileName = "t3-plugin-launcher.config.json";
    public const string PayloadResourceName = "payload.zip";
    public const string IconResourceName = "icon.png";

    public static string DefaultInstallDir()
    {
        return Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs",
            "t3code-plugin-launcher"
        );
    }

    public static string GetDirMutexName(string installDir)
    {
        var normalized = Path.GetFullPath(installDir).TrimEnd('\\').ToLowerInvariant();
        using (var sha = SHA256.Create())
        {
            var hash = sha.ComputeHash(Encoding.UTF8.GetBytes(normalized));
            var sb = new StringBuilder(16);
            for (int i = 0; i < 8; i++) sb.Append(hash[i].ToString("x2"));
            return "Local\\T3PluginSetup_" + sb.ToString();
        }
    }

    public static string DetectT3CodeExe()
    {
        var envExe = Environment.GetEnvironmentVariable("T3_CODE_EXE");
        if (!string.IsNullOrEmpty(envExe) && File.Exists(envExe)) return envExe;

        var localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        var candidates = new[]
        {
            Path.Combine(localApp, "Programs", "t3code", "T3 Code (Beta).exe"),
            Path.Combine(localApp, "Programs", "t3code", "T3 Code.exe"),
            Path.Combine(progFiles, "t3code", "T3 Code (Beta).exe"),
            Path.Combine(progFiles, "t3code", "T3 Code.exe")
        };
        foreach (var path in candidates)
        {
            if (File.Exists(path)) return path;
        }
        return "";
    }

    public static string GetRegisteredInstallDir()
    {
        try
        {
            using (var key = Registry.CurrentUser.OpenSubKey(UninstallRegKey))
            {
                if (key != null)
                {
                    var val = key.GetValue("InstallLocation") as string;
                    if (!string.IsNullOrEmpty(val)) return val.Trim();
                }
            }
        }
        catch { }
        return "";
    }

    public static string ReadConfiguredT3Exe(string installDir)
    {
        if (string.IsNullOrEmpty(installDir)) return "";
        try
        {
            var cfgPath = Path.Combine(installDir, ConfigFileName);
            if (!File.Exists(cfgPath)) return "";
            var ser = new JavaScriptSerializer();
            var cfg = ser.DeserializeObject(File.ReadAllText(cfgPath, Encoding.UTF8)) as Dictionary<string, object>;
            if (cfg != null && cfg.ContainsKey("exePath") && cfg["exePath"] != null)
            {
                var raw = Convert.ToString(cfg["exePath"]).Trim();
                if (!string.IsNullOrEmpty(raw))
                {
                    return Path.IsPathRooted(raw) ? raw : Path.GetFullPath(Path.Combine(installDir, raw));
                }
            }
        }
        catch { }
        return "";
    }

    public static bool IsProtectedSystemDirectory(string dir)
    {
        if (string.IsNullOrEmpty(dir)) return true;
        string full;
        try { full = Path.GetFullPath(dir).TrimEnd('\\'); }
        catch { return true; }

        var root = Path.GetPathRoot(full);
        if (!string.IsNullOrEmpty(root) && string.Equals(full, root.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        var specialFolders = new[]
        {
            Environment.GetFolderPath(Environment.SpecialFolder.Windows),
            Environment.GetFolderPath(Environment.SpecialFolder.System),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads"),
            Path.GetTempPath()
        };

        foreach (var sf in specialFolders)
        {
            if (string.IsNullOrEmpty(sf)) continue;
            string sfFull;
            try { sfFull = Path.GetFullPath(sf).TrimEnd('\\'); }
            catch { continue; }
            if (string.Equals(full, sfFull, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }
        return false;
    }

    public static bool IsReparsePoint(string path)
    {
        if (string.IsNullOrEmpty(path)) return false;
        if (!File.Exists(path) && !Directory.Exists(path)) return false;
        try
        {
            var attrs = File.GetAttributes(path);
            return (attrs & FileAttributes.ReparsePoint) != 0;
        }
        catch
        {
            return true; // Fail closed if attributes cannot be inspected.
        }
    }

    public static void AssertNoReparsePointAnywhereInPath(string path)
    {
        if (string.IsNullOrEmpty(path)) throw new InvalidOperationException("路径不能为空。");
        var fullPath = Path.GetFullPath(path).TrimEnd('\\');
        var root = Path.GetPathRoot(fullPath);
        if (string.IsNullOrEmpty(root)) throw new InvalidOperationException("无效路径：" + fullPath);

        // Check volume root itself if needed, then walk every ancestor and leaf component down from root.
        var remainder = fullPath.Substring(root.Length).TrimStart('\\');
        if (string.IsNullOrEmpty(remainder)) return;

        string current = root.TrimEnd('\\') + "\\";
        var parts = remainder.Split(new[] { '\\' }, StringSplitOptions.RemoveEmptyEntries);
        foreach (var part in parts)
        {
            current = Path.Combine(current, part);
            if (IsReparsePoint(current))
            {
                throw new InvalidOperationException("路径包含符号链接或目录联接（Junction），已中止操作：" + current);
            }
        }
    }

    public static void AssertNoReparsePointAlongManagedPath(string installDir, string relativePath)
    {
        AssertNoReparsePointAnywhereInPath(installDir);
        if (string.IsNullOrEmpty(relativePath)) return;

        var fullDest = Path.GetFullPath(Path.Combine(installDir, relativePath));
        AssertNoReparsePointAnywhereInPath(fullDest);
    }

    public static string ComputeFileSha256Hex(string filePath)
    {
        using (var sha = SHA256.Create())
        using (var fs = File.OpenRead(filePath))
        {
            var hash = sha.ComputeHash(fs);
            var sb = new StringBuilder(hash.Length * 2);
            foreach (var b in hash) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }
    }

    public static bool IsDirectoryEmpty(string dir)
    {
        if (!Directory.Exists(dir)) return true;
        return Directory.GetFileSystemEntries(dir).Length == 0;
    }

    public static bool IsPendingSelfUninstallOnly(string dir)
    {
        if (!Directory.Exists(dir)) return false;
        var entries = Directory.GetFileSystemEntries(dir);
        if (entries.Length == 0) return true;
        bool hasMarker = false;
        foreach (var entry in entries)
        {
            var name = Path.GetFileName(entry);
            if (name.StartsWith(UninstallMarkerPrefix, StringComparison.OrdinalIgnoreCase))
            {
                hasMarker = true;
                continue;
            }
            if (string.Equals(name, UninstallerExeName, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }
            return false;
        }
        return hasMarker;
    }

    public static bool HasValidManifest(string dir)
    {
        if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return false;
        try { AssertNoReparsePointAnywhereInPath(dir); }
        catch { return false; }
        var manifestPath = Path.Combine(dir, ManifestFileName);
        if (!File.Exists(manifestPath) || IsReparsePoint(manifestPath)) return false;
        try
        {
            var ser = new JavaScriptSerializer();
            var obj = ser.DeserializeObject(File.ReadAllText(manifestPath, Encoding.UTF8)) as Dictionary<string, object>;
            return obj != null && obj.ContainsKey("files") && obj["files"] is object[];
        }
        catch
        {
            return false;
        }
    }

    public static bool IsVerifiedInstallation(string dir)
    {
        if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return false;
        try { AssertNoReparsePointAnywhereInPath(dir); }
        catch { return false; }
        if (HasValidManifest(dir)) return true;
        // Allow in-place upgrade over a legacy v1.0 portable directory containing all core files.
        return File.Exists(Path.Combine(dir, LauncherExeName)) &&
               File.Exists(Path.Combine(dir, "runtime", "manager.js")) &&
               File.Exists(Path.Combine(dir, "plugins", "side-ask.js"));
    }

    public static bool IsDefaultT3Location(string exePath)
    {
        if (string.IsNullOrEmpty(exePath)) return true;
        var detected = DetectT3CodeExe();
        if (string.IsNullOrEmpty(detected)) return false;
        return string.Equals(Path.GetFullPath(exePath), Path.GetFullPath(detected), StringComparison.OrdinalIgnoreCase);
    }
}

internal sealed class InstallManifest
{
    public string InstallId;
    public string Version;
    public List<string> Files = new List<string>();
    public List<string> Dirs = new List<string>();

    public static InstallManifest TryLoad(string installDir)
    {
        try { SetupConfig.AssertNoReparsePointAnywhereInPath(installDir); }
        catch { return null; }
        var path = Path.Combine(installDir, SetupConfig.ManifestFileName);
        if (!File.Exists(path) || SetupConfig.IsReparsePoint(path)) return null;
        try
        {
            var ser = new JavaScriptSerializer();
            var obj = ser.DeserializeObject(File.ReadAllText(path, Encoding.UTF8)) as Dictionary<string, object>;
            if (obj == null) return null;
            var manifest = new InstallManifest();
            if (obj.ContainsKey("installId") && obj["installId"] != null) manifest.InstallId = Convert.ToString(obj["installId"]);
            if (obj.ContainsKey("version") && obj["version"] != null) manifest.Version = Convert.ToString(obj["version"]);
            var filesArr = obj.ContainsKey("files") ? obj["files"] as object[] : null;
            if (filesArr == null) return null;
            foreach (var f in filesArr)
            {
                if (f != null) manifest.Files.Add(Convert.ToString(f));
            }
            var dirsArr = obj.ContainsKey("dirs") ? obj["dirs"] as object[] : null;
            if (dirsArr != null)
            {
                foreach (var d in dirsArr)
                {
                    if (d != null) manifest.Dirs.Add(Convert.ToString(d));
                }
            }
            return manifest;
        }
        catch
        {
            return null;
        }
    }

    public void Save(string installDir)
    {
        var path = Path.Combine(installDir, SetupConfig.ManifestFileName);
        SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, SetupConfig.ManifestFileName);
        var payload = new Dictionary<string, object>
        {
            { "installId", string.IsNullOrEmpty(InstallId) ? Guid.NewGuid().ToString("N") : InstallId },
            { "version", Version ?? SetupConfig.AppVersion },
            { "files", Files.ToArray() },
            { "dirs", Dirs.ToArray() }
        };
        var ser = new JavaScriptSerializer();
        File.WriteAllText(path, ser.Serialize(payload), new UTF8Encoding(false));
    }
}

internal static class ShellShortcut
{
    public static void Create(string linkPath, string targetPath, string workingDir, string description, string iconPath)
    {
        var dir = Path.GetDirectoryName(linkPath);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

        var shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) return;
        object shell = null;
        object shortcut = null;
        try
        {
            shell = Activator.CreateInstance(shellType);
            shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { linkPath });
            var scType = shortcut.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
            scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { iconPath + ",0" });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
        }
        finally
        {
            if (shortcut != null && Marshal.IsComObject(shortcut)) Marshal.ReleaseComObject(shortcut);
            if (shell != null && Marshal.IsComObject(shell)) Marshal.ReleaseComObject(shell);
        }
    }

    public static string GetTargetPath(string linkPath)
    {
        if (string.IsNullOrEmpty(linkPath) || !File.Exists(linkPath)) return "";
        var shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) return "";
        object shell = null;
        object shortcut = null;
        try
        {
            shell = Activator.CreateInstance(shellType);
            shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { linkPath });
            var scType = shortcut.GetType();
            var target = scType.InvokeMember("TargetPath", BindingFlags.GetProperty, null, shortcut, null) as string;
            return target ?? "";
        }
        catch
        {
            return "";
        }
        finally
        {
            if (shortcut != null && Marshal.IsComObject(shortcut)) Marshal.ReleaseComObject(shortcut);
            if (shell != null && Marshal.IsComObject(shell)) Marshal.ReleaseComObject(shell);
        }
    }
}

internal static class InstallEngine
{
    private static Mutex AcquireDirLock(string installDir)
    {
        var mutex = new Mutex(false, SetupConfig.GetDirMutexName(installDir));
        bool acquired = false;
        try
        {
            acquired = mutex.WaitOne(15000, false);
        }
        catch (AbandonedMutexException)
        {
            acquired = true;
        }
        if (!acquired)
        {
            mutex.Dispose();
            throw new TimeoutException("安装目录正在被另一个安装或卸载进程使用，请稍后再试。");
        }
        return mutex;
    }

    public static void StopLauncherProcessesInDir(string installDir)
    {
        if (string.IsNullOrEmpty(installDir)) return;
        string fullRoot;
        try { fullRoot = Path.GetFullPath(installDir).TrimEnd('\\') + "\\"; }
        catch { return; }

        int selfId = Process.GetCurrentProcess().Id;
        foreach (var p in Process.GetProcesses())
        {
            using (p)
            {
                try
                {
                    if (p.Id == selfId) continue;
                    string procPath = null;
                    try { procPath = p.MainModule.FileName; } catch { }
                    if (string.IsNullOrEmpty(procPath)) continue;
                    if (Path.GetFullPath(procPath).StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
                    {
                        if (!p.CloseMainWindow() || !p.WaitForExit(1500))
                        {
                            p.Kill();
                            p.WaitForExit(1500);
                        }
                    }
                }
                catch { }
            }
        }
    }

    private static string ValidateSafeRelativePath(string installDir, string fullRoot, string rawRel)
    {
        var relPath = (rawRel ?? "").Replace('/', '\\').TrimStart('\\');
        if (string.IsNullOrEmpty(relPath)) return null;
        if (Path.IsPathRooted(relPath))
        {
            throw new InvalidOperationException("拒绝绝对路径：" + relPath);
        }
        var destPath = Path.GetFullPath(Path.Combine(installDir, relPath));
        if (!destPath.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("拒绝越界路径：" + relPath);
        }
        return relPath;
    }

    private static void TrackParentDirs(string relPath, HashSet<string> dirSet)
    {
        var cur = Path.GetDirectoryName(relPath);
        while (!string.IsNullOrEmpty(cur))
        {
            dirSet.Add(cur);
            cur = Path.GetDirectoryName(cur);
        }
    }

    public static void Install(
        string installDir,
        string customT3ExePath,
        bool createDesktopShortcut,
        bool createStartMenuShortcut,
        bool registerUninstaller,
        Action<int, string> onProgress)
    {
        if (string.IsNullOrEmpty(installDir)) throw new ArgumentException("安装路径不能为空。");
        installDir = Path.GetFullPath(installDir);
        if (SetupConfig.IsProtectedSystemDirectory(installDir))
        {
            throw new InvalidOperationException("不能直接安装到系统目录或用户主目录，请选择独立子目录（例如 …\\t3code-plugin-launcher）。");
        }
        SetupConfig.AssertNoReparsePointAnywhereInPath(installDir);

        string fullRoot = installDir.TrimEnd('\\') + "\\";

        using (var dirLock = AcquireDirLock(installDir))
        {
            try
            {
                SetupConfig.AssertNoReparsePointAnywhereInPath(installDir);
                if (Directory.Exists(installDir) &&
                    !SetupConfig.IsDirectoryEmpty(installDir) &&
                    !SetupConfig.IsVerifiedInstallation(installDir) &&
                    !SetupConfig.IsPendingSelfUninstallOnly(installDir))
                {
                    throw new InvalidOperationException("目标目录已存在其他文件，请选择空目录或新建独立子目录（例如 …\\t3code-plugin-launcher）。");
                }

                // Invalidate any pending deferred uninstall token from an earlier uninstall before writing files.
                if (Directory.Exists(installDir))
                {
                    foreach (var marker in Directory.GetFiles(installDir, SetupConfig.UninstallMarkerPrefix + "*"))
                    {
                        try { if (!SetupConfig.IsReparsePoint(marker)) File.Delete(marker); } catch { }
                    }
                }

                var previousManifest = InstallManifest.TryLoad(installDir);

                if (onProgress != null) onProgress(10, "正在停止旧版启动器进程…");
                StopLauncherProcessesInDir(installDir);
                Directory.CreateDirectory(installDir);

                var installedFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var installedDirs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                if (onProgress != null) onProgress(30, "正在释放插件与启动器文件…");
                var asm = Assembly.GetExecutingAssembly();
                using (var resStream = asm.GetManifestResourceStream(SetupConfig.PayloadResourceName))
                {
                    if (resStream == null)
                    {
                        throw new InvalidOperationException("安装包内部缺少 payload.zip 资源。");
                    }

                    using (var archive = new ZipArchive(resStream, ZipArchiveMode.Read))
                    {
                        int total = Math.Max(1, archive.Entries.Count);
                        int idx = 0;
                        foreach (var entry in archive.Entries)
                        {
                            idx++;
                            var relPath = ValidateSafeRelativePath(installDir, fullRoot, entry.FullName);
                            if (string.IsNullOrEmpty(relPath)) continue;

                            var destPath = Path.GetFullPath(Path.Combine(installDir, relPath));
                            SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, relPath);

                            if (entry.FullName.EndsWith("/") || entry.FullName.EndsWith("\\"))
                            {
                                Directory.CreateDirectory(destPath);
                                installedDirs.Add(relPath.TrimEnd('\\'));
                                TrackParentDirs(relPath.TrimEnd('\\'), installedDirs);
                                continue;
                            }

                            var parent = Path.GetDirectoryName(destPath);
                            if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);
                            TrackParentDirs(relPath, installedDirs);

                            using (var inStream = entry.Open())
                            using (var outStream = File.Create(destPath))
                            {
                                inStream.CopyTo(outStream);
                            }

                            installedFiles.Add(relPath);

                            if (onProgress != null)
                            {
                                int pct = 30 + (int)(45.0 * idx / total);
                                onProgress(pct, "正在释放 " + relPath);
                            }
                        }
                    }
                }

                // Clean up obsolete built-in files from an older manifest (never touches user-added custom plugins).
                if (previousManifest != null)
                {
                    foreach (var oldRel in previousManifest.Files)
                    {
                        if (string.IsNullOrEmpty(oldRel)) continue;
                        if (string.Equals(oldRel, SetupConfig.UninstallerExeName, StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(oldRel, SetupConfig.ConfigFileName, StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(oldRel, SetupConfig.ManifestFileName, StringComparison.OrdinalIgnoreCase))
                        {
                            continue;
                        }
                        if (!installedFiles.Contains(oldRel))
                        {
                            try
                            {
                                var safeOld = ValidateSafeRelativePath(installDir, fullRoot, oldRel);
                                if (!string.IsNullOrEmpty(safeOld))
                                {
                                    SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, safeOld);
                                    var oldFull = Path.GetFullPath(Path.Combine(installDir, safeOld));
                                    if (File.Exists(oldFull)) File.Delete(oldFull);
                                }
                            }
                            catch { }
                        }
                    }
                }

                // Persist custom T3 Code path when non-default; clear stale exePath if switched back to default.
                var cfgPath = Path.Combine(installDir, SetupConfig.ConfigFileName);
                SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, SetupConfig.ConfigFileName);
                var ser = new JavaScriptSerializer();
                if (!string.IsNullOrEmpty(customT3ExePath) && File.Exists(customT3ExePath) && !SetupConfig.IsDefaultT3Location(customT3ExePath))
                {
                    if (onProgress != null) onProgress(78, "正在写入 T3 Code 路径配置…");
                    Dictionary<string, object> cfg = null;
                    if (File.Exists(cfgPath))
                    {
                        try { cfg = ser.DeserializeObject(File.ReadAllText(cfgPath, Encoding.UTF8)) as Dictionary<string, object>; }
                        catch { }
                    }
                    if (cfg == null) cfg = new Dictionary<string, object>();
                    cfg["exePath"] = customT3ExePath;
                    File.WriteAllText(cfgPath, ser.Serialize(cfg), new UTF8Encoding(false));
                }
                else if (File.Exists(cfgPath) && !string.IsNullOrEmpty(customT3ExePath) && SetupConfig.IsDefaultT3Location(customT3ExePath))
                {
                    try
                    {
                        var cfg = ser.DeserializeObject(File.ReadAllText(cfgPath, Encoding.UTF8)) as Dictionary<string, object>;
                        if (cfg != null && cfg.Remove("exePath"))
                        {
                            if (cfg.Count == 0) File.Delete(cfgPath);
                            else File.WriteAllText(cfgPath, ser.Serialize(cfg), new UTF8Encoding(false));
                        }
                    }
                    catch { }
                }

                var launcherPath = Path.Combine(installDir, SetupConfig.LauncherExeName);
                if (!File.Exists(launcherPath))
                {
                    throw new FileNotFoundException("释放后未找到核心启动器：" + launcherPath);
                }

                // Always place Uninstall.exe inside installDir so both registered & portable installs can uninstall cleanly.
                var selfExe = Process.GetCurrentProcess().MainModule.FileName;
                var uninstallerPath = Path.Combine(installDir, SetupConfig.UninstallerExeName);
                SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, SetupConfig.UninstallerExeName);
                if (!string.Equals(Path.GetFullPath(selfExe), Path.GetFullPath(uninstallerPath), StringComparison.OrdinalIgnoreCase))
                {
                    File.Copy(selfExe, uninstallerPath, true);
                }
                installedFiles.Add(SetupConfig.UninstallerExeName);

                // Write verified installation manifest (deepest dirs first for safe empty-only removal).
                var sortedFiles = new List<string>(installedFiles);
                sortedFiles.Sort(StringComparer.OrdinalIgnoreCase);
                var sortedDirs = new List<string>(installedDirs);
                sortedDirs.Sort((a, b) =>
                {
                    int cmp = b.Length.CompareTo(a.Length);
                    return cmp != 0 ? cmp : StringComparer.OrdinalIgnoreCase.Compare(a, b);
                });
                var manifest = new InstallManifest
                {
                    InstallId = Guid.NewGuid().ToString("N"),
                    Version = SetupConfig.AppVersion,
                    Files = sortedFiles,
                    Dirs = sortedDirs
                };
                manifest.Save(installDir);

                if (onProgress != null) onProgress(86, "正在创建快捷方式…");
                if (createDesktopShortcut)
                {
                    var desktopLink = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                        SetupConfig.ShortcutName
                    );
                    ShellShortcut.Create(desktopLink, launcherPath, installDir, "启动 T3 Code 桌面端并自动加载插件", launcherPath);
                }

                if (createStartMenuShortcut)
                {
                    var startMenuLink = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                        SetupConfig.ShortcutName
                    );
                    ShellShortcut.Create(startMenuLink, launcherPath, installDir, "启动 T3 Code 桌面端并自动加载插件", launcherPath);
                }

                if (registerUninstaller)
                {
                    if (onProgress != null) onProgress(94, "正在注册 Windows 卸载入口…");
                    long totalBytes = 0;
                    foreach (var rel in sortedFiles)
                    {
                        try { totalBytes += new FileInfo(Path.Combine(installDir, rel)).Length; } catch { }
                    }
                    int sizeKb = Math.Max(1, (int)(totalBytes / 1024));

                    using (var key = Registry.CurrentUser.CreateSubKey(SetupConfig.UninstallRegKey))
                    {
                        if (key != null)
                        {
                            key.SetValue("DisplayName", SetupConfig.AppName);
                            key.SetValue("DisplayVersion", SetupConfig.AppVersion);
                            key.SetValue("Publisher", SetupConfig.Publisher);
                            key.SetValue("InstallLocation", installDir);
                            key.SetValue("DisplayIcon", launcherPath + ",0");
                            key.SetValue("UninstallString", "\"" + uninstallerPath + "\" --uninstall");
                            key.SetValue("QuietUninstallString", "\"" + uninstallerPath + "\" --uninstall --silent");
                            key.SetValue("EstimatedSize", sizeKb, RegistryValueKind.DWord);
                            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                        }
                    }
                }

                if (onProgress != null) onProgress(100, "安装完成");
            }
            finally
            {
                try { dirLock.ReleaseMutex(); } catch { }
            }
        }
    }

    public static void Uninstall(string installDir, bool removeRegistry)
    {
        if (string.IsNullOrEmpty(installDir)) throw new ArgumentException("卸载目录不能为空。");
        installDir = Path.GetFullPath(installDir);

        if (SetupConfig.IsProtectedSystemDirectory(installDir))
        {
            throw new InvalidOperationException("拒绝卸载受保护的系统或用户目录：" + installDir);
        }
        SetupConfig.AssertNoReparsePointAnywhereInPath(installDir);
        if (!Directory.Exists(installDir))
        {
            if (removeRegistry)
            {
                try { Registry.CurrentUser.DeleteSubKeyTree(SetupConfig.UninstallRegKey, false); } catch { }
            }
            return;
        }

        string fullRoot = installDir.TrimEnd('\\') + "\\";

        using (var dirLock = AcquireDirLock(installDir))
        {
            try
            {
                SetupConfig.AssertNoReparsePointAnywhereInPath(installDir);
                var manifest = InstallManifest.TryLoad(installDir);
                if (manifest == null)
                {
                    throw new InvalidOperationException(
                        "目标目录缺少有效的安装清单（" + SetupConfig.ManifestFileName + "），为避免误删无关文件已中止卸载：\n" + installDir
                    );
                }

                StopLauncherProcessesInDir(installDir);

                var failures = new List<string>();
                var selfExe = Path.GetFullPath(Process.GetCurrentProcess().MainModule.FileName);
                bool needDeferredSelfDelete = false;

                // 1. Delete ONLY files recorded in our verified installation manifest (never traverses junctions or unrelated files).
                foreach (var rel in manifest.Files)
                {
                    string safeRel;
                    try { safeRel = ValidateSafeRelativePath(installDir, fullRoot, rel); }
                    catch (Exception ex) { failures.Add(rel + " (" + ex.Message + ")"); continue; }
                    if (string.IsNullOrEmpty(safeRel)) continue;

                    var filePath = Path.GetFullPath(Path.Combine(installDir, safeRel));
                    if (string.Equals(filePath, selfExe, StringComparison.OrdinalIgnoreCase))
                    {
                        needDeferredSelfDelete = true;
                        continue;
                    }

                    try
                    {
                        SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, safeRel);
                        if (File.Exists(filePath))
                        {
                            File.SetAttributes(filePath, FileAttributes.Normal);
                            File.Delete(filePath);
                        }
                    }
                    catch (Exception ex)
                    {
                        failures.Add(safeRel + " (" + ex.Message + ")");
                    }
                }

                // 2. Remove config file (keep manifest intact until all deletions succeed so retries always work).
                var cfgPath = Path.Combine(installDir, SetupConfig.ConfigFileName);
                try
                {
                    SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, SetupConfig.ConfigFileName);
                    if (File.Exists(cfgPath))
                    {
                        File.SetAttributes(cfgPath, FileAttributes.Normal);
                        File.Delete(cfgPath);
                    }
                }
                catch (Exception ex)
                {
                    failures.Add(SetupConfig.ConfigFileName + " (" + ex.Message + ")");
                }

                // 3. Remove Desktop & Start Menu shortcuts ONLY if their target points inside this installDir.
                var candidateLinks = new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), SetupConfig.ShortcutName),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), SetupConfig.ShortcutName)
                };
                foreach (var lnk in candidateLinks)
                {
                    try
                    {
                        if (!File.Exists(lnk) || SetupConfig.IsReparsePoint(lnk)) continue;
                        var target = ShellShortcut.GetTargetPath(lnk);
                        if (!string.IsNullOrEmpty(target) &&
                            Path.GetFullPath(target).StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
                        {
                            File.Delete(lnk);
                        }
                    }
                    catch (Exception ex)
                    {
                        failures.Add(lnk + " (" + ex.Message + ")");
                    }
                }

                // 4. Remove ONLY empty managed directories (deepest-first); unrelated files & custom plugins are preserved.
                foreach (var relDir in manifest.Dirs)
                {
                    try
                    {
                        var safeDir = ValidateSafeRelativePath(installDir, fullRoot, relDir);
                        if (string.IsNullOrEmpty(safeDir)) continue;
                        SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, safeDir);
                        var fullDir = Path.GetFullPath(Path.Combine(installDir, safeDir));
                        if (Directory.Exists(fullDir) && SetupConfig.IsDirectoryEmpty(fullDir))
                        {
                            Directory.Delete(fullDir, false);
                        }
                    }
                    catch (Exception ex)
                    {
                        failures.Add(relDir + " (" + ex.Message + ")");
                    }
                }

                // Abort BEFORE deleting manifest or registry entry if any managed removal failed, so retry works cleanly.
                if (failures.Count > 0)
                {
                    throw new IOException("部分文件未能移除（可关闭占用程序后重试卸载）：\n" + string.Join("\n", failures.ToArray()));
                }

                // 5. All managed files succeeded — now remove manifest and registry entry.
                var manifestPath = Path.Combine(installDir, SetupConfig.ManifestFileName);
                SetupConfig.AssertNoReparsePointAlongManagedPath(installDir, SetupConfig.ManifestFileName);
                if (File.Exists(manifestPath))
                {
                    File.SetAttributes(manifestPath, FileAttributes.Normal);
                    File.Delete(manifestPath);
                }

                if (removeRegistry)
                {
                    try { Registry.CurrentUser.DeleteSubKeyTree(SetupConfig.UninstallRegKey, false); }
                    catch (Exception ex) { throw new IOException("无法删除卸载注册表项：" + ex.Message, ex); }
                }

                // 6. Remove installDir ONLY if completely empty; if running as Uninstall.exe inside installDir,
                // bind the deferred cleanup helper to (no new manifest + exact uninstall token + exact selfExe SHA-256)
                // under the per-directory Mutex so an intervening reinstall can never be deleted.
                if (needDeferredSelfDelete && selfExe.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
                {
                    int pid = Process.GetCurrentProcess().Id;
                    string mutexName = SetupConfig.GetDirMutexName(installDir);
                    string selfHash = SetupConfig.ComputeFileSha256Hex(selfExe);
                    string tokenName = SetupConfig.UninstallMarkerPrefix + Guid.NewGuid().ToString("N");
                    string markerPath = Path.Combine(installDir, tokenName);
                    File.WriteAllText(markerPath, selfHash, new UTF8Encoding(false));

                    string psSelf = selfExe.Replace("'", "''");
                    string psDir = installDir.Replace("'", "''");
                    string psManifest = manifestPath.Replace("'", "''");
                    string psMarker = markerPath.Replace("'", "''");
                    string psMutex = mutexName.Replace("'", "''");

                    var psScript =
                        "$ErrorActionPreference='Stop';" +
                        "function Test-NoReparse([string]$p){" +
                        "  $full=[System.IO.Path]::GetFullPath($p).TrimEnd('\\');" +
                        "  $root=[System.IO.Path]::GetPathRoot($full);" +
                        "  $rem=$full.Substring($root.Length).TrimStart('\\');" +
                        "  $cur=$root.TrimEnd('\\')+'\\';" +
                        "  foreach($part in ($rem -split '\\\\')){ if(-not $part){continue}; $cur=[System.IO.Path]::Combine($cur,$part);" +
                        "    if([System.IO.File]::Exists($cur) -or [System.IO.Directory]::Exists($cur)){" +
                        "      if(([System.IO.File]::GetAttributes($cur) -band [System.IO.FileAttributes]::ReparsePoint) -ne 0){ return $false }" +
                        "    }" +
                        "  }; return $true" +
                        "};" +
                        "try { Wait-Process -Id " + pid + " -Timeout 15 -ErrorAction SilentlyContinue } catch {};" +
                        "$m = New-Object System.Threading.Mutex($false, '" + psMutex + "');" +
                        "$got = $false;" +
                        "try { try { $got = $m.WaitOne(15000, $false) } catch [System.Threading.AbandonedMutexException] { $got = $true };" +
                        "if ($got) {" +
                        "  if ((Test-NoReparse '" + psDir + "') -and (-not [System.IO.File]::Exists('" + psManifest + "')) -and [System.IO.File]::Exists('" + psMarker + "')) {" +
                        "    if ((Test-NoReparse '" + psSelf + "') -and [System.IO.File]::Exists('" + psSelf + "')) {" +
                        "      $sha = [System.Security.Cryptography.SHA256]::Create();" +
                        "      try { $fs = [System.IO.File]::OpenRead('" + psSelf + "'); try { $hex = -join ($sha.ComputeHash($fs) | ForEach-Object { $_.ToString('x2') }) } finally { $fs.Dispose() } } finally { $sha.Dispose() };" +
                        "      if ($hex -eq '" + selfHash + "') {" +
                        "        for ($i=0; $i -lt 25; $i++) {" +
                        "          if (-not [System.IO.File]::Exists('" + psSelf + "')) { break };" +
                        "          try { [System.IO.File]::Delete('" + psSelf + "'); break } catch { Start-Sleep -Milliseconds 200 }" +
                        "        }" +
                        "      }" +
                        "    };" +
                        "    if ((Test-NoReparse '" + psMarker + "') -and [System.IO.File]::Exists('" + psMarker + "')) { try { [System.IO.File]::Delete('" + psMarker + "') } catch {} };" +
                        "    if ((Test-NoReparse '" + psDir + "') -and [System.IO.Directory]::Exists('" + psDir + "') -and ([System.IO.Directory]::GetFileSystemEntries('" + psDir + "').Length -eq 0)) {" +
                        "      [System.IO.Directory]::Delete('" + psDir + "', $false)" +
                        "    }" +
                        "  }" +
                        "}} finally { if ($got) { try { $m.ReleaseMutex() } catch {} }; $m.Dispose() }";

                    var encoded = Convert.ToBase64String(Encoding.Unicode.GetBytes(psScript));
                    using (Process.Start(new ProcessStartInfo
                    {
                        FileName = "powershell.exe",
                        Arguments = "-NoProfile -WindowStyle Hidden -EncodedCommand " + encoded,
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        WindowStyle = ProcessWindowStyle.Hidden
                    })) { }
                }
                else
                {
                    if (Directory.Exists(installDir) && SetupConfig.IsDirectoryEmpty(installDir))
                    {
                        Directory.Delete(installDir, false);
                    }
                }
            }
            finally
            {
                try { dirLock.ReleaseMutex(); } catch { }
            }
        }
    }
}

internal sealed class InstallerWindow : Window
{
    private readonly Border _card;
    private readonly TextBox _t3PathBox;
    private readonly TextBlock _t3Badge;
    private readonly TextBox _installDirBox;
    private readonly CheckBox _chkDesktop;
    private readonly CheckBox _chkStartMenu;
    private readonly CheckBox _chkLaunchNow;
    private readonly ProgressBar _progressBar;
    private readonly TextBlock _statusLabel;
    private readonly Button _primaryBtn;
    private readonly Button _secondaryBtn;
    private readonly StackPanel _configSection;
    private readonly StackPanel _doneSection;
    private readonly TextBlock _doneDirLabel;

    private bool _installed;
    private bool _alreadyLaunched;
    private bool _busy;

    public InstallerWindow()
    {
        Title = SetupConfig.AppName + " 安装向导";
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ResizeMode = ResizeMode.NoResize;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Width = 520;
        SizeToContent = SizeToContent.Height;

        TextOptions.SetTextFormattingMode(this, TextFormattingMode.Ideal);
        TextOptions.SetTextRenderingMode(this, TextRenderingMode.ClearType);
        RenderOptions.SetBitmapScalingMode(this, BitmapScalingMode.HighQuality);

        var borderBrush = new LinearGradientBrush(
            Color.FromArgb(48, 255, 255, 255),
            Color.FromArgb(14, 255, 255, 255),
            90.0
        );
        var bgBrush = new LinearGradientBrush(
            Color.FromArgb(250, 18, 19, 25),
            Color.FromArgb(252, 11, 12, 16),
            90.0
        );

        _card = new Border
        {
            Width = 468,
            Margin = new Thickness(26, 22, 26, 26),
            CornerRadius = new CornerRadius(22),
            BorderThickness = new Thickness(1),
            BorderBrush = borderBrush,
            Background = bgBrush,
            HorizontalAlignment = HorizontalAlignment.Center,
            VerticalAlignment = VerticalAlignment.Center,
            Effect = new DropShadowEffect
            {
                Color = Colors.Black,
                BlurRadius = 38,
                ShadowDepth = 14,
                Opacity = 0.62,
                Direction = 270
            }
        };

        var rootStack = new StackPanel { Margin = new Thickness(26, 22, 26, 24) };

        // Draggable Top Header
        var topRow = new Grid { Margin = new Thickness(0, 0, 0, 18), Cursor = Cursors.SizeAll };
        topRow.MouseLeftButtonDown += (s, e) => { if (e.ButtonState == MouseButtonState.Pressed) DragMove(); };
        topRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        topRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        topRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

        var logoImg = LoadEmbeddedLogo();
        if (logoImg != null)
        {
            var img = new Image
            {
                Source = logoImg,
                Width = 40,
                Height = 40,
                Margin = new Thickness(0, 0, 14, 0),
                Stretch = Stretch.Uniform
            };
            Grid.SetColumn(img, 0);
            topRow.Children.Add(img);
        }

        var titleStack = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        titleStack.Children.Add(new TextBlock
        {
            Text = SetupConfig.AppName,
            FontFamily = new FontFamily("Segoe UI Variable Display, Segoe UI"),
            FontSize = 16.5,
            FontWeight = FontWeights.SemiBold,
            Foreground = new SolidColorBrush(Color.FromRgb(245, 247, 250))
        });
        titleStack.Children.Add(new TextBlock
        {
            Text = "v" + SetupConfig.AppVersion + " · T3 Code 插件启动器（无需安装 Node.js）",
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 11.5,
            Foreground = new SolidColorBrush(Color.FromRgb(142, 149, 166)),
            Margin = new Thickness(0, 2, 0, 0)
        });
        Grid.SetColumn(titleStack, 1);
        topRow.Children.Add(titleStack);

        var closeBtn = CreateGhostIconButton("✕");
        closeBtn.Click += (s, e) => { if (!_busy) Close(); };
        Grid.SetColumn(closeBtn, 2);
        topRow.Children.Add(closeBtn);
        rootStack.Children.Add(topRow);

        // Concise summary card
        var envCard = new Border
        {
            CornerRadius = new CornerRadius(12),
            BorderThickness = new Thickness(1),
            BorderBrush = new SolidColorBrush(Color.FromArgb(26, 255, 255, 255)),
            Background = new SolidColorBrush(Color.FromArgb(14, 255, 255, 255)),
            Padding = new Thickness(14, 10, 14, 10),
            Margin = new Thickness(0, 0, 0, 14)
        };
        var envStack = new StackPanel();
        envStack.Children.Add(MakeStatusLine("●", Color.FromRgb(52, 211, 153), "免 Node.js、免管理员权限，绝不改动原版 T3 Code"));
        envStack.Children.Add(MakeStatusLine("●", Color.FromRgb(148, 163, 184), "自带 2 款实用插件：划词 Ask 进侧边栏 · 启动开屏动画"));
        envCard.Child = envStack;
        rootStack.Children.Add(envCard);

        // Configuration section
        _configSection = new StackPanel();

        var existingDir = SetupConfig.GetRegisteredInstallDir();
        var initialInstallDir = !string.IsNullOrEmpty(existingDir) ? existingDir : SetupConfig.DefaultInstallDir();
        var isUpgrade = SetupConfig.IsVerifiedInstallation(initialInstallDir);

        // T3 Code Path row
        var t3HeaderRow = new DockPanel { Margin = new Thickness(0, 0, 0, 5) };
        t3HeaderRow.Children.Add(new TextBlock
        {
            Text = "T3 Code 桌面端位置",
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 12,
            Foreground = new SolidColorBrush(Color.FromRgb(210, 215, 226))
        });
        _t3Badge = new TextBlock
        {
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 11,
            HorizontalAlignment = HorizontalAlignment.Right
        };
        DockPanel.SetDock(_t3Badge, Dock.Right);
        t3HeaderRow.Children.Add(_t3Badge);
        _configSection.Children.Add(t3HeaderRow);

        var t3Row = new Grid { Margin = new Thickness(0, 0, 0, 12) };
        t3Row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        t3Row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

        var configuredT3 = SetupConfig.ReadConfiguredT3Exe(initialInstallDir);
        var detectedT3 = !string.IsNullOrEmpty(configuredT3) && File.Exists(configuredT3)
            ? configuredT3
            : SetupConfig.DetectT3CodeExe();
        _t3PathBox = CreateDarkTextBox(detectedT3);
        _t3PathBox.TextChanged += (s, e) => RefreshT3Badge();
        Grid.SetColumn(_t3PathBox, 0);
        t3Row.Children.Add(_t3PathBox);

        var browseT3Btn = CreateSmallButton("浏览…");
        browseT3Btn.Margin = new Thickness(8, 0, 0, 0);
        browseT3Btn.Click += (s, e) =>
        {
            var dlg = new OpenFileDialog
            {
                Title = "选择 T3 Code 可执行文件",
                Filter = "T3 Code 可执行文件 (*.exe)|*.exe|所有文件 (*.*)|*.*",
                FileName = "T3 Code (Beta).exe"
            };
            if (dlg.ShowDialog(this) == true)
            {
                _t3PathBox.Text = dlg.FileName;
            }
        };
        Grid.SetColumn(browseT3Btn, 1);
        t3Row.Children.Add(browseT3Btn);
        _configSection.Children.Add(t3Row);
        RefreshT3Badge();

        // Install directory row
        _configSection.Children.Add(new TextBlock
        {
            Text = "安装目录（覆盖升级自动保留自定义插件）",
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 12,
            Foreground = new SolidColorBrush(Color.FromRgb(210, 215, 226)),
            Margin = new Thickness(0, 0, 0, 5)
        });

        var dirRow = new Grid { Margin = new Thickness(0, 0, 0, 14) };
        dirRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        dirRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

        _installDirBox = CreateDarkTextBox(initialInstallDir);
        Grid.SetColumn(_installDirBox, 0);
        dirRow.Children.Add(_installDirBox);

        var browseDirBtn = CreateSmallButton("选择…");
        browseDirBtn.Margin = new Thickness(8, 0, 0, 0);
        browseDirBtn.Click += (s, e) =>
        {
            using (var dlg = new System.Windows.Forms.FolderBrowserDialog())
            {
                dlg.Description = "选择 T3 Code Plugin Launcher 安装目录";
                dlg.ShowNewFolderButton = true;
                var cur = (_installDirBox.Text ?? "").Trim();
                if (!string.IsNullOrEmpty(cur) && Directory.Exists(cur)) dlg.SelectedPath = cur;
                if (dlg.ShowDialog() == System.Windows.Forms.DialogResult.OK && !string.IsNullOrEmpty(dlg.SelectedPath))
                {
                    var picked = dlg.SelectedPath.TrimEnd('\\');
                    if (SetupConfig.IsProtectedSystemDirectory(picked) ||
                        (!SetupConfig.IsDirectoryEmpty(picked) && !SetupConfig.IsVerifiedInstallation(picked)))
                    {
                        picked = Path.Combine(picked, "t3code-plugin-launcher");
                    }
                    _installDirBox.Text = picked;
                }
            }
        };
        Grid.SetColumn(browseDirBtn, 1);
        dirRow.Children.Add(browseDirBtn);
        _configSection.Children.Add(dirRow);

        // Options checkboxes
        var optsPanel = new StackPanel { Margin = new Thickness(0, 0, 0, 14) };
        _chkDesktop = CreateDarkCheckBox("创建桌面快捷方式（右键可固定到任务栏）", true);
        _chkStartMenu = CreateDarkCheckBox("添加到开始菜单 & 注册系统「应用」卸载入口", true);
        _chkLaunchNow = CreateDarkCheckBox("安装完成后立即启动 T3 Plugin Launcher", true);
        optsPanel.Children.Add(_chkDesktop);
        optsPanel.Children.Add(_chkStartMenu);
        optsPanel.Children.Add(_chkLaunchNow);
        _configSection.Children.Add(optsPanel);

        rootStack.Children.Add(_configSection);

        // Done section
        _doneSection = new StackPanel
        {
            Visibility = Visibility.Collapsed,
            Margin = new Thickness(0, 4, 0, 16)
        };
        _doneSection.Children.Add(new TextBlock
        {
            Text = "安装完成",
            FontFamily = new FontFamily("Segoe UI Variable Display, Microsoft YaHei UI"),
            FontSize = 17,
            FontWeight = FontWeights.SemiBold,
            Foreground = new SolidColorBrush(Color.FromRgb(52, 211, 153)),
            Margin = new Thickness(0, 0, 0, 6)
        });
        _doneDirLabel = new TextBlock
        {
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 12,
            TextWrapping = TextWrapping.Wrap,
            Foreground = new SolidColorBrush(Color.FromRgb(200, 206, 218)),
            LineHeight = 20
        };
        _doneSection.Children.Add(_doneDirLabel);
        rootStack.Children.Add(_doneSection);

        // Progress bar & status
        _progressBar = new ProgressBar
        {
            Height = 4,
            Minimum = 0,
            Maximum = 100,
            Value = 0,
            Background = new SolidColorBrush(Color.FromArgb(26, 255, 255, 255)),
            Foreground = new SolidColorBrush(Color.FromRgb(244, 245, 248)),
            BorderThickness = new Thickness(0),
            Visibility = Visibility.Collapsed,
            Margin = new Thickness(0, 0, 0, 8)
        };
        rootStack.Children.Add(_progressBar);

        _statusLabel = new TextBlock
        {
            Text = "",
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 11.5,
            Foreground = new SolidColorBrush(Color.FromRgb(148, 154, 170)),
            Margin = new Thickness(0, 0, 0, 14),
            Visibility = Visibility.Collapsed,
            TextWrapping = TextWrapping.Wrap
        };
        rootStack.Children.Add(_statusLabel);

        // Action Buttons
        var btnRow = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            HorizontalAlignment = HorizontalAlignment.Right
        };

        _secondaryBtn = CreateActionButton("取消", false);
        _secondaryBtn.Margin = new Thickness(0, 0, 10, 0);
        _secondaryBtn.Click += (s, e) =>
        {
            if (_busy) return;
            if (_installed)
            {
                try { using (Process.Start("explorer.exe", _installDirBox.Text.Trim())) { } } catch { }
            }
            else
            {
                Close();
            }
        };

        _primaryBtn = CreateActionButton(isUpgrade ? "一键升级" : "一键安装", true);
        _primaryBtn.Click += OnPrimaryClicked;

        btnRow.Children.Add(_secondaryBtn);
        btnRow.Children.Add(_primaryBtn);
        rootStack.Children.Add(btnRow);

        _card.Child = rootStack;
        Content = _card;
    }

    private void RefreshT3Badge()
    {
        var p = (_t3PathBox.Text ?? "").Trim();
        if (!string.IsNullOrEmpty(p) && File.Exists(p))
        {
            _t3Badge.Text = "✓ 已找到";
            _t3Badge.Foreground = new SolidColorBrush(Color.FromRgb(52, 211, 153));
        }
        else
        {
            _t3Badge.Text = "未自动找到（可点右侧浏览选择）";
            _t3Badge.Foreground = new SolidColorBrush(Color.FromRgb(251, 191, 36));
        }
    }

    private void OnPrimaryClicked(object sender, RoutedEventArgs e)
    {
        if (_busy) return;

        if (_installed)
        {
            if (!_alreadyLaunched)
            {
                var launcher = Path.Combine(_installDirBox.Text.Trim(), SetupConfig.LauncherExeName);
                if (File.Exists(launcher))
                {
                    using (Process.Start(new ProcessStartInfo
                    {
                        FileName = launcher,
                        WorkingDirectory = _installDirBox.Text.Trim(),
                        UseShellExecute = true
                    })) { }
                }
            }
            Close();
            return;
        }

        var installDir = (_installDirBox.Text ?? "").Trim();
        var t3Exe = (_t3PathBox.Text ?? "").Trim();
        if (string.IsNullOrEmpty(installDir))
        {
            MessageBox.Show("请指定有效的安装目录。", SetupConfig.AppName, MessageBoxButton.OK, MessageBoxImage.Warning);
            return;
        }

        _busy = true;
        _primaryBtn.IsEnabled = false;
        _secondaryBtn.IsEnabled = false;
        _progressBar.Visibility = Visibility.Visible;
        _statusLabel.Visibility = Visibility.Visible;
        _statusLabel.Foreground = new SolidColorBrush(Color.FromRgb(148, 154, 170));
        _statusLabel.Text = "正在准备安装…";

        bool mkDesktop = _chkDesktop.IsChecked == true;
        bool mkStart = _chkStartMenu.IsChecked == true;
        bool launchAfter = _chkLaunchNow.IsChecked == true;

        var worker = new Thread(() =>
        {
            try
            {
                InstallEngine.Install(installDir, t3Exe, mkDesktop, mkStart, mkStart, (pct, msg) =>
                {
                    Dispatcher.BeginInvoke((Action)(() =>
                    {
                        _progressBar.Value = pct;
                        _statusLabel.Text = msg;
                    }));
                });

                Dispatcher.BeginInvoke((Action)(() =>
                {
                    _busy = false;
                    _installed = true;
                    _configSection.Visibility = Visibility.Collapsed;
                    _doneSection.Visibility = Visibility.Visible;
                    _doneDirLabel.Text =
                        "已安装到：\n" + Path.GetFullPath(installDir) + "\n\n" +
                        "右键桌面或开始菜单中的「T3 Plugin Launcher」→「固定到任务栏」，以后即可一键启动。\n" +
                        "后续可在 Windows「设置 → 应用」中随时卸载，不影响原版 T3 Code。";
                    _secondaryBtn.Content = "打开安装目录";
                    _secondaryBtn.IsEnabled = true;

                    if (launchAfter)
                    {
                        _alreadyLaunched = true;
                        _primaryBtn.Content = "完成";
                        _primaryBtn.IsEnabled = true;
                        var launcher = Path.Combine(installDir, SetupConfig.LauncherExeName);
                        if (File.Exists(launcher))
                        {
                            using (Process.Start(new ProcessStartInfo
                            {
                                FileName = launcher,
                                WorkingDirectory = installDir,
                                UseShellExecute = true
                            })) { }
                        }
                    }
                    else
                    {
                        _alreadyLaunched = false;
                        _primaryBtn.Content = "启动 T3 Code 并关闭";
                        _primaryBtn.IsEnabled = true;
                    }
                }));
            }
            catch (Exception ex)
            {
                Dispatcher.BeginInvoke((Action)(() =>
                {
                    _busy = false;
                    _primaryBtn.IsEnabled = true;
                    _secondaryBtn.IsEnabled = true;
                    _statusLabel.Text = "安装失败：" + ex.Message;
                    _statusLabel.Foreground = new SolidColorBrush(Color.FromRgb(248, 113, 113));
                }));
            }
        }) { IsBackground = true };
        worker.Start();
    }

    private static BitmapImage LoadEmbeddedLogo()
    {
        try
        {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(SetupConfig.IconResourceName))
            {
                if (s == null) return null;
                var bmp = new BitmapImage();
                bmp.BeginInit();
                bmp.CacheOption = BitmapCacheOption.OnLoad;
                bmp.StreamSource = s;
                bmp.DecodePixelWidth = 128;
                bmp.EndInit();
                bmp.Freeze();
                return bmp;
            }
        }
        catch { return null; }
    }

    private static StackPanel MakeStatusLine(string dot, Color dotColor, string text)
    {
        var row = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 2, 0, 2) };
        row.Children.Add(new TextBlock
        {
            Text = dot,
            Foreground = new SolidColorBrush(dotColor),
            FontSize = 10,
            VerticalAlignment = VerticalAlignment.Center,
            Margin = new Thickness(0, 0, 8, 0)
        });
        row.Children.Add(new TextBlock
        {
            Text = text,
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 11.5,
            Foreground = new SolidColorBrush(Color.FromRgb(218, 222, 232)),
            VerticalAlignment = VerticalAlignment.Center
        });
        return row;
    }

    private static TextBox CreateDarkTextBox(string text)
    {
        return new TextBox
        {
            Text = text ?? "",
            FontFamily = new FontFamily("Consolas, Segoe UI Variable Text"),
            FontSize = 11.5,
            Foreground = new SolidColorBrush(Color.FromRgb(236, 240, 248)),
            CaretBrush = Brushes.White,
            Background = new SolidColorBrush(Color.FromArgb(20, 255, 255, 255)),
            BorderBrush = new SolidColorBrush(Color.FromArgb(40, 255, 255, 255)),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(9, 6, 9, 6),
            VerticalContentAlignment = VerticalAlignment.Center
        };
    }

    private static CheckBox CreateDarkCheckBox(string text, bool isChecked)
    {
        return new CheckBox
        {
            Content = text,
            IsChecked = isChecked,
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 12,
            Foreground = new SolidColorBrush(Color.FromRgb(215, 220, 230)),
            Margin = new Thickness(0, 4, 0, 4),
            Cursor = Cursors.Hand
        };
    }

    private static Button CreateGhostIconButton(string text)
    {
        var btn = CreateActionButton(text, false);
        btn.Padding = new Thickness(8, 4, 8, 4);
        btn.Background = Brushes.Transparent;
        return btn;
    }

    private static Button CreateSmallButton(string text)
    {
        var btn = CreateActionButton(text, false);
        btn.Padding = new Thickness(11, 6, 11, 6);
        return btn;
    }

    private static Button CreateActionButton(string text, bool primary)
    {
        var bgNormal = primary
            ? new SolidColorBrush(Color.FromRgb(244, 245, 248))
            : new SolidColorBrush(Color.FromArgb(24, 255, 255, 255));
        var bgHover = primary
            ? new SolidColorBrush(Color.FromRgb(255, 255, 255))
            : new SolidColorBrush(Color.FromArgb(44, 255, 255, 255));

        var btn = new Button
        {
            Content = text,
            Cursor = Cursors.Hand,
            FontFamily = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI"),
            FontSize = 12,
            FontWeight = primary ? FontWeights.SemiBold : FontWeights.Normal,
            Foreground = primary ? new SolidColorBrush(Color.FromRgb(14, 16, 22)) : Brushes.White,
            Padding = new Thickness(16, 8, 16, 8),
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

internal static class SetupProgram
{
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("shcore.dll")]
    private static extern int SetProcessDpiAwareness(int awareness);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    private static void EnableHighDpi()
    {
        try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { }
        try { SetProcessDpiAwareness(2); return; } catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        bool uninstall = false;
        bool silent = false;
        bool noRegister = false;
        string customDir = null;
        string customT3 = null;

        for (int i = 0; i < args.Length; i++)
        {
            var a = args[i];
            if (string.Equals(a, "--uninstall", StringComparison.OrdinalIgnoreCase)) uninstall = true;
            else if (string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase)) silent = true;
            else if (string.Equals(a, "--no-register", StringComparison.OrdinalIgnoreCase)) noRegister = true;
            else if (string.Equals(a, "--dir", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) customDir = args[++i];
            else if (string.Equals(a, "--t3-exe", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) customT3 = args[++i];
        }

        EnableHighDpi();

        if (uninstall)
        {
            string targetDir = customDir;
            if (string.IsNullOrEmpty(targetDir))
            {
                var baseDir = AppDomain.CurrentDomain.BaseDirectory;
                var selfName = Path.GetFileName(Process.GetCurrentProcess().MainModule.FileName);
                if (string.Equals(selfName, SetupConfig.UninstallerExeName, StringComparison.OrdinalIgnoreCase) &&
                    !SetupConfig.IsProtectedSystemDirectory(baseDir) &&
                    SetupConfig.HasValidManifest(baseDir))
                {
                    targetDir = baseDir;
                }
                else
                {
                    var regDir = SetupConfig.GetRegisteredInstallDir();
                    targetDir = !string.IsNullOrEmpty(regDir) ? regDir : SetupConfig.DefaultInstallDir();
                }
            }

            if (!silent)
            {
                var confirm = MessageBox.Show(
                    "确定要卸载 " + SetupConfig.AppName + " 吗？\n\n将移除已安装的启动器与内置文件：\n" + targetDir + "\n（自定义插件与原版 T3 Code 均不受影响）",
                    "卸载 " + SetupConfig.AppName,
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Question
                );
                if (confirm != MessageBoxResult.Yes) return 0;
            }
            try
            {
                InstallEngine.Uninstall(targetDir, !noRegister);
                if (!silent)
                {
                    MessageBox.Show(SetupConfig.AppName + " 已卸载完成。", SetupConfig.AppName, MessageBoxButton.OK, MessageBoxImage.Information);
                }
                return 0;
            }
            catch (Exception ex)
            {
                if (!silent) MessageBox.Show("卸载失败：\n" + ex.Message, SetupConfig.AppName, MessageBoxButton.OK, MessageBoxImage.Error);
                else Console.Error.WriteLine("Silent uninstall failed: " + ex.Message);
                return 1;
            }
        }

        if (silent)
        {
            var targetDir = !string.IsNullOrEmpty(customDir) ? customDir : SetupConfig.DefaultInstallDir();
            try
            {
                InstallEngine.Install(targetDir, customT3 ?? SetupConfig.DetectT3CodeExe(), false, false, !noRegister, null);
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("Silent install failed: " + ex.Message);
                return 1;
            }
        }

        var app = new Application();
        app.Run(new InstallerWindow());
        return 0;
    }
}
