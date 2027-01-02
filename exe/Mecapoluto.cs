// Lanzador de escritorio de Mecapoluto.
// Lleva la web dentro del .exe, la sirve solo en este ordenador (http://localhost:8081) y la abre
// en una ventana propia de Edge o Chrome. Al cerrar la ventana, el programa termina.
// También enseña en Windows los avisos que manda la página (notificación e icono de la barra de tareas).
// Se compila con compilar.bat (compilador de .NET Framework incluido en Windows: C# 5).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Management;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Mecapoluto")]
[assembly: AssemblyProduct("Mecapoluto")]

static class Program
{
#if PRUEBA
    const string Url = "http://localhost:8082/";
    const string DataName = "BazarNosTale-prueba";
#else
    // Mismo puerto que servir.bat.
    const string Url = "http://localhost:8081/";
    const string DataName = "BazarNosTale"; // el nombre de siempre: ahí están los avisos y ajustes de cada uno
#endif
    public const string AppName = "Mecapoluto";
    public const string OldName = "Bazar NosTale"; // nombre anterior; al actualizarse, la ventana abierta aún se llama así
    const string UpdatedFlag = "--actualizado";
    static readonly string DataFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), DataName);


    static readonly Dictionary<string, string> Types = new Dictionary<string, string>
    {
        { ".html", "text/html; charset=utf-8" },
        { ".js", "text/javascript; charset=utf-8" },
        { ".css", "text/css; charset=utf-8" },
        { ".json", "application/json; charset=utf-8" },
        { ".webmanifest", "application/manifest+json; charset=utf-8" },
        { ".png", "image/png" },
        { ".jpg", "image/jpeg" },
        { ".txt", "text/plain; charset=utf-8" },
    };

    [STAThread]
    static void Main(string[] args)
    {
        // Recién actualizada: la ventana sigue abierta y solo hay que relevar al programa anterior cuando termine.
        bool updated = args.Length == 2 && args[0] == UpdatedFlag;
        if (updated) WaitForPrevious(args[1]);

        HttpListener server = null;
        if (!AlreadyServing())
        {
            try
            {
                server = new HttpListener();
                server.Prefixes.Add(Url);
                server.Start();
            }
            catch (Exception e)
            {
                MessageBox.Show("No puedo abrir la app: otro programa está usando el puerto 8081.\n\nSi tienes abierta la versión anterior (Bazar NosTale), ciérrala y vuelve a probar.\n\n" + e.Message,
                    AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
            HttpListener running = server;
            Thread thread = new Thread(delegate() { Serve(running); });
            thread.IsBackground = true;
            thread.Start();
        }

        // La ventana se vigila en otro hilo; este atiende las notificaciones.
        if (server != null) alerts = new WindowsAlerts();
        Thread window = new Thread(delegate()
        {
            try { OpenWindow(!updated); }
            catch (Exception e)
            {
                MessageBox.Show("No he podido abrir la ventana.\n\n" + e.Message, AppName,
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finished = true;
        });
        window.SetApartmentState(ApartmentState.STA);
        window.IsBackground = true;
        window.Start();
        if (server != null) Updater.Start(DataFolder,
            delegate(string title, string text) { alerts.Notify(title, text); },
            delegate { restart = finished = true; });
        using (System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer())
        {
            timer.Interval = 300;
            timer.Tick += delegate { if (finished) Application.ExitThread(); };
            timer.Start();
            Application.Run();
        }
        if (alerts != null) alerts.Dispose();
        if (server != null) server.Close();
        if (restart) Relaunch();
    }

    static void WaitForPrevious(string id)
    {
        try { using (Process previous = Process.GetProcessById(int.Parse(id))) previous.WaitForExit(20000); }
        catch { /* ya ha terminado */ }
    }

    static void Relaunch()
    {
        string program = Assembly.GetExecutingAssembly().Location;
        string arguments = UpdatedFlag + " " + Process.GetCurrentProcess().Id;
        try { Process.Start(program, arguments); }
        catch
        {
            // Por ejemplo, un antivirus la ha bloqueado: se sigue con la versión de antes.
            try
            {
                Updater.Undo();
                Process.Start(program, arguments);
            }
            catch (Exception e)
            {
                MessageBox.Show("No he podido volver a abrir la app tras actualizarla. Ábrela tú.\n\n" + e.Message, AppName,
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    // GET: en qué punto está la actualización. POST: instalarla; solo desde la propia app, igual que los avisos.
    static void Update(HttpListenerContext context)
    {
        HttpListenerRequest request = context.Request;
        if (request.HttpMethod == "POST")
        {
            bool allowed = request.Headers["Origin"] == Url.TrimEnd('/') && request.Headers["X-Bazar-Actualizar"] == "1";
            context.Response.StatusCode = allowed ? 204 : 403;
            if (allowed) Updater.Install();
            return;
        }
        byte[] data = Encoding.UTF8.GetBytes(Updater.Status());
        context.Response.ContentType = Types[".json"];
        context.Response.Headers["Cache-Control"] = "no-store";
        context.Response.ContentLength64 = data.Length;
        context.Response.OutputStream.Write(data, 0, data.Length);
    }

    static volatile bool finished;
    static volatile bool restart;
    static volatile WindowsAlerts alerts;

    // Aviso de la página: la primera línea es el título y el resto, el texto. Solo se admite desde la propia app:
    // otra web no puede enviar esta cabecera sin un permiso que aquí nunca se da.
    static void Alert(HttpListenerContext context)
    {
        HttpListenerRequest request = context.Request;
        string origin = request.Headers["Origin"];
        int count;
        WindowsAlerts target = alerts;
        if (request.HttpMethod != "POST" || origin != Url.TrimEnd('/') || target == null
            || !int.TryParse(request.Headers["X-Bazar-Avisos"], out count))
        {
            context.Response.StatusCode = 403;
            return;
        }
        char[] buffer = new char[1000];
        int length;
        using (StreamReader reader = new StreamReader(request.InputStream, Encoding.UTF8)) length = reader.ReadBlock(buffer, 0, buffer.Length);
        string[] parts = new string(buffer, 0, length).Split(new[] { '\n' }, 2);
        target.Show(parts[0].Trim(), parts.Length > 1 ? parts[1].Trim() : "", Math.Max(0, count));
        context.Response.StatusCode = 204;
    }

    const int MaxImage = 40 * 1024 * 1024;

    // Devuelve el texto de la captura que manda la página; solo desde la propia app, igual que los avisos.
    static void ReadImage(HttpListenerContext context)
    {
        HttpListenerRequest request = context.Request;
        if (request.HttpMethod != "POST" || request.Headers["Origin"] != Url.TrimEnd('/') || request.Headers["X-Bazar-Leer"] != "1"
            || request.ContentLength64 <= 0 || request.ContentLength64 > MaxImage)
        {
            context.Response.StatusCode = 403;
            return;
        }
        string text;
        try
        {
            using (MemoryStream image = new MemoryStream())
            {
                request.InputStream.CopyTo(image);
                text = Reader.Read(image.ToArray());
            }
        }
        catch (Exception e)
        {
            // Sin Windows 10 o sin el idioma instalado.
            context.Response.StatusCode = 500;
            text = "No he podido leer la captura: " + e.GetBaseException().Message;
        }
        byte[] data = Encoding.UTF8.GetBytes(text);
        context.Response.ContentType = "text/plain; charset=utf-8";
        context.Response.Headers["Cache-Control"] = "no-store";
        context.Response.ContentLength64 = data.Length;
        context.Response.OutputStream.Write(data, 0, data.Length);
    }

    // La app ya está abierta (otra ventana del .exe o servir.bat): basta con abrir otra ventana.
    static bool AlreadyServing()
    {
        try
        {
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create(Url);
            request.Timeout = 1500;
            request.Proxy = null;
            using (WebResponse response = request.GetResponse())
            using (StreamReader reader = new StreamReader(response.GetResponseStream()))
                return reader.ReadToEnd().Contains("<title>" + AppName + "</title>");
        }
        catch { return false; }
    }

    static void Serve(HttpListener server)
    {
        while (server.IsListening)
        {
            HttpListenerContext context;
            try { context = server.GetContext(); }
            catch { return; } // servidor cerrado
            ThreadPool.QueueUserWorkItem(delegate { Answer(context); });
        }
    }

    // Solo entrega los archivos incluidos en el .exe; nunca lee del disco.
    static void Answer(HttpListenerContext context)
    {
        try
        {
            string path = context.Request.Url.AbsolutePath.TrimStart('/');
            if (path == "aviso" || path == "actualizacion" || path == "leer")
            {
                if (path == "aviso") Alert(context);
                else if (path == "leer") ReadImage(context);
                else Update(context);
                context.Response.Close();
                return;
            }
            if (path.IndexOf('.') < 0 && path.IndexOf('/') < 0) path = "index.html"; // también las páginas de la app (/mapas, /hadas), que no son archivos
            using (Stream file = Assembly.GetExecutingAssembly().GetManifestResourceStream("web/" + path))
            {
                if (file == null) context.Response.StatusCode = 404;
                else
                {
                    string type;
                    Types.TryGetValue(Path.GetExtension(path), out type);
                    context.Response.ContentType = type ?? "application/octet-stream";
                    context.Response.Headers["Cache-Control"] = "no-cache";
                    context.Response.ContentLength64 = file.Length;
                    if (context.Request.HttpMethod != "HEAD") file.CopyTo(context.Response.OutputStream);
                }
            }
            context.Response.Close();
        }
        catch { /* el navegador ha cortado la conexión */ }
    }

    // open: false tras una actualización, cuando la ventana ya está abierta y solo hay que esperar a que se cierre.
    static void OpenWindow(bool open)
    {
#if PRUEBA
        Thread.Sleep(60000);
        return;
#else
        string browser = FindBrowser();
        if (browser == null)
        {
            if (open) Process.Start(Url);
            MessageBox.Show(AppName + " está abierto en tu navegador.\n\nCierra este mensaje cuando termines de usarlo.",
                AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        // Perfil propio: guarda aquí los ajustes de la app y permite saber cuándo se cierra su ventana.
        string profile = Path.Combine(DataFolder, Path.GetFileNameWithoutExtension(browser));
        Directory.CreateDirectory(profile);
        ProcessStartInfo info = new ProcessStartInfo(browser, "--app=" + Url + " --user-data-dir=\"" + profile
            + "\" --no-first-run --no-default-browser-check --disable-background-mode"
            // Para que los avisos suenen y sigan buscando con la ventana minimizada.
            + " --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling"
            + " --disable-backgrounding-occluded-windows --disable-renderer-backgrounding");
        info.UseShellExecute = false;
        if (open) using (Process process = Process.Start(info)) process.WaitForExit();
        // El navegador puede relanzarse con otro proceso: se espera a que no quede ninguno con este perfil.
        while (ProfileInUse(Path.GetFileName(browser), profile)) Thread.Sleep(2000);
#endif
    }

    static bool ProfileInUse(string exe, string profile)
    {
        try
        {
            using (ManagementObjectSearcher search = new ManagementObjectSearcher(
                "SELECT CommandLine FROM Win32_Process WHERE Name = '" + exe + "'"))
                foreach (ManagementBaseObject process in search.Get())
                {
                    string line = process["CommandLine"] as string;
                    if (line != null && line.IndexOf(profile, StringComparison.OrdinalIgnoreCase) >= 0) return true;
                }
        }
        catch { /* sin acceso a WMI */ }
        return false;
    }

    static string FindBrowser()
    {
        string[] roots =
        {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        };
        foreach (string app in new[] { @"Microsoft\Edge\Application\msedge.exe", @"Google\Chrome\Application\chrome.exe" })
            foreach (string root in roots)
            {
                string path = Path.Combine(root, app);
                if (File.Exists(path)) return path;
            }
        return null;
    }
}

// Notificación de Windows, icono junto al reloj y número de avisos en el botón de la barra de tareas.
sealed class WindowsAlerts : IDisposable
{
    readonly NotifyIcon tray = new NotifyIcon();
    readonly Control ui = new Control(); // para pasar al hilo de la interfaz
    ITaskbarList3 taskbar;
    IntPtr badge = IntPtr.Zero;

    public WindowsAlerts()
    {
        IntPtr handle = ui.Handle; // crea el control en este hilo
        tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        tray.Text = Program.AppName;
        tray.Visible = true;
        tray.MouseClick += delegate { BringToFront(); };
        tray.BalloonTipClicked += delegate { BringToFront(); };
        try
        {
            taskbar = (ITaskbarList3)new TaskbarList();
            taskbar.HrInit();
        }
        catch { taskbar = null; }
    }

    public void Show(string title, string text, int count)
    {
        try { ui.BeginInvoke((MethodInvoker)delegate { ShowNow(title, text, count); }); }
        catch (InvalidOperationException) { /* se está cerrando */ }
    }

    // Notificación sin cambiar el número de avisos.
    public void Notify(string title, string text) { Show(title, text, lastCount); }

    volatile int lastCount;

    void ShowNow(string title, string text, int count)
    {
        lastCount = count;
        tray.Text = count > 0 ? Program.AppName + ": " + count + " sin ver" : Program.AppName;
        List<IntPtr> windows = FindWindows();
        SetBadge(windows, count);
        if (title == "") return;
        // Límites de Windows: 63 caracteres de título y 255 de texto.
        tray.ShowBalloonTip(10000, Cut(title, 63), Cut(text == "" ? " " : text, 255), ToolTipIcon.None);
        foreach (IntPtr window in windows)
        {
            FLASHWINFO flash = new FLASHWINFO();
            flash.cbSize = (uint)Marshal.SizeOf(typeof(FLASHWINFO));
            flash.hwnd = window;
            flash.dwFlags = 2 | 12; // parpadea en la barra hasta que se abra la ventana
            flash.uCount = 5;
            FlashWindowEx(ref flash);
        }
    }

    static string Cut(string s, int max) { return s.Length <= max ? s : s.Substring(0, max - 1) + "…"; }

    // Círculo rojo con el número sobre el icono de la app en la barra de tareas.
    void SetBadge(List<IntPtr> windows, int count)
    {
        if (taskbar == null) return;
        IntPtr old = badge;
        badge = IntPtr.Zero;
        if (count > 0)
            using (Bitmap image = new Bitmap(32, 32))
            using (Graphics g = Graphics.FromImage(image))
            using (Font font = new Font("Segoe UI", count > 9 ? 15 : 20, FontStyle.Bold, GraphicsUnit.Pixel))
            using (SolidBrush red = new SolidBrush(Color.FromArgb(229, 72, 77)))
            using (StringFormat center = new StringFormat())
            {
                center.Alignment = center.LineAlignment = StringAlignment.Center;
                g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAlias;
                g.FillEllipse(red, 0, 0, 31, 31);
                g.DrawString(count > 99 ? "99" : count.ToString(), font, Brushes.White, new RectangleF(-4, 0, 40, 33), center);
                badge = image.GetHicon();
            }
        foreach (IntPtr window in windows)
            try { taskbar.SetOverlayIcon(window, badge, count > 0 ? count + " avisos sin ver" : ""); }
            catch { /* la ventana se ha cerrado */ }
        if (old != IntPtr.Zero) DestroyIcon(old);
    }

    static void BringToFront()
    {
        foreach (IntPtr window in FindWindows())
        {
            if (IsIconic(window)) ShowWindow(window, 9); // restaurar
            SetForegroundWindow(window);
            return;
        }
    }

    // Ventanas de la app: las de Edge o Chrome cuyo título es exactamente el de la página, con o sin número de avisos.
    static List<IntPtr> FindWindows()
    {
        List<IntPtr> found = new List<IntPtr>();
        EnumWindows(delegate(IntPtr window, IntPtr unused)
        {
            StringBuilder text = new StringBuilder(256);
            GetClassName(window, text, text.Capacity);
            if (!IsWindowVisible(window) || !text.ToString().StartsWith("Chrome_WidgetWin")) return true;
            text.Length = 0;
            GetWindowText(window, text, text.Capacity);
            string title = text.ToString();
            if (title.StartsWith("(") && title.IndexOf(") ") > 0) title = title.Substring(title.IndexOf(") ") + 2);
            if (title == Program.AppName || title == Program.OldName) found.Add(window);
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public void Dispose()
    {
        tray.Visible = false;
        tray.Dispose();
        ui.Dispose();
        if (badge != IntPtr.Zero) DestroyIcon(badge);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct FLASHWINFO { public uint cbSize; public IntPtr hwnd; public uint dwFlags; public uint uCount; public uint dwTimeout; }

    delegate bool WindowCallback(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool FlashWindowEx(ref FLASHWINFO info);
    [DllImport("user32.dll")] static extern bool EnumWindows(WindowCallback callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr icon);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder text, int max);

    [ComImport, Guid("56FDF344-FD6D-11d0-958A-006097C9A090")]
    class TaskbarList { }

    // Solo se usan HrInit y SetOverlayIcon; las demás están para respetar el orden de la interfaz de Windows.
    [ComImport, Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ITaskbarList3
    {
        void HrInit();
        void AddTab(IntPtr window);
        void DeleteTab(IntPtr window);
        void ActivateTab(IntPtr window);
        void SetActiveAlt(IntPtr window);
        void MarkFullscreenWindow(IntPtr window, bool fullscreen);
        void SetProgressValue(IntPtr window, ulong completed, ulong total);
        void SetProgressState(IntPtr window, int flags);
        void RegisterTab(IntPtr tab, IntPtr window);
        void UnregisterTab(IntPtr tab);
        void SetTabOrder(IntPtr tab, IntPtr before);
        void SetTabActive(IntPtr tab, IntPtr window, uint reserved);
        void ThumbBarAddButtons(IntPtr window, uint count, IntPtr buttons);
        void ThumbBarUpdateButtons(IntPtr window, uint count, IntPtr buttons);
        void ThumbBarSetImageList(IntPtr window, IntPtr images);
        void SetOverlayIcon(IntPtr window, IntPtr icon, [MarshalAs(UnmanagedType.LPWStr)] string description);
    }
}
