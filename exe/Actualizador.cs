// Actualizaciones: mira si hay una versión publicada más nueva y, solo si se pide desde la app, la descarga y sustituye el .exe.
// La versión publicada son tres archivos de GitHub Releases, creados con publicar.bat:
//   version.txt     firma (primera línea) y, firmados, versión, SHA-256 y tamaño del .exe y novedades
//   Mecapoluto.exe  el programa (y una copia, BazarNosTale.exe: el nombre que piden las versiones anteriores al cambio de nombre)
// Solo se instala lo que esté firmado con la clave privada que corresponde a exe\clave-publica.xml.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class Updater
{
    const int CheckMinutes = 30;
    const int MaxInfoBytes = 20000;
    const int MaxProgramBytes = 100 * 1024 * 1024;

    static readonly object gate = new object();
    static Version available;
    static string notes = "", hash = "", state = "idle", error = "";
    static int size, progress;

    static readonly string Program = Assembly.GetExecutingAssembly().Location;
    static string NewFile { get { return Program + ".nueva"; } }
    static string OldFile { get { return Program + ".anterior"; } }

    public static Version Current { get { return Assembly.GetExecutingAssembly().GetName().Version; } }

    // found: hay una versión nueva (se llama una vez por versión). ready: el .exe ya está cambiado y toca reiniciar.
    public static void Start(string settingsFolder, Action<string, string> found, Action ready)
    {
        ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072; // TLS 1.2, que GitHub exige
        onReady = ready;
        Thread thread = new Thread(delegate()
        {
            CleanUp();
            if (Repository == "") return; // todavía no se ha publicado ninguna versión
            string seenFile = Path.Combine(settingsFolder, "version-avisada.txt");
            while (true)
            {
                try
                {
                    if (Check() && ReadSeen(seenFile) != available.ToString(3))
                    {
                        found("Nueva versión " + available.ToString(3), (notes == "" ? "" : notes + "\n") + "Pulsa el icono de descarga de la app para actualizarla.");
                        Directory.CreateDirectory(settingsFolder);
                        File.WriteAllText(seenFile, available.ToString(3));
                    }
                }
                catch { /* sin conexión o sin nada publicado: se vuelve a mirar más tarde */ }
                Thread.Sleep(CheckMinutes * 60000);
            }
        });
        thread.IsBackground = true;
        thread.Start();
    }

    static Action onReady;

    static string ReadSeen(string path)
    {
        try { return File.ReadAllText(path).Trim(); } catch { return ""; }
    }

    static string Resource(string name)
    {
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (stream == null) return "";
            using (StreamReader reader = new StreamReader(stream)) return reader.ReadToEnd().Trim();
        }
    }

    static string Repository
    {
        get
        {
            string repository = Resource("actualizaciones/repositorio");
            return Regex.IsMatch(repository, @"^[\w.-]+/[\w.-]+$") ? repository : "";
        }
    }

#if PRUEBA
    static string InfoUrl { get { return "http://localhost:8099/version.txt"; } }
    static string ProgramUrl(Version version) { return "http://localhost:8099/Mecapoluto.exe"; }
#else
    static string InfoUrl { get { return "https://github.com/" + Repository + "/releases/latest/download/version.txt"; } }
    static string ProgramUrl(Version version) { return "https://github.com/" + Repository + "/releases/download/v" + version.ToString(3) + "/Mecapoluto.exe"; }
#endif

    static HttpWebRequest Request(string url)
    {
        HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
        request.UserAgent = "Mecapoluto";
        request.Timeout = request.ReadWriteTimeout = 30000;
        request.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
        return request;
    }

    // Lee lo publicado. Devuelve true si es más nuevo que esta versión.
    static bool Check()
    {
        byte[] data;
        using (WebResponse response = Request(InfoUrl).GetResponse())
        using (Stream stream = response.GetResponseStream())
        using (MemoryStream copy = new MemoryStream())
        {
            byte[] buffer = new byte[4096];
            int read;
            while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
            {
                copy.Write(buffer, 0, read);
                if (copy.Length > MaxInfoBytes) throw new InvalidDataException();
            }
            data = copy.ToArray();
        }

        int end = Array.IndexOf(data, (byte)'\n');
        if (end < 0) throw new InvalidDataException();
        byte[] signature = Convert.FromBase64String(Encoding.ASCII.GetString(data, 0, end).Trim());
        byte[] body = new byte[data.Length - end - 1];
        Array.Copy(data, end + 1, body, 0, body.Length);
        using (RSACryptoServiceProvider rsa = new RSACryptoServiceProvider())
        {
            rsa.PersistKeyInCsp = false;
            rsa.FromXmlString(Resource("actualizaciones/clave"));
            if (!rsa.VerifyData(body, "SHA256", signature)) throw new CryptographicException("firma incorrecta");
        }

        string[] lines = Encoding.UTF8.GetString(body).Split(new[] { '\n' }, 4);
        Version version = Version.Parse(lines[0]);
        lock (gate)
        {
            if (version <= Trim(Current) || state == "working" || state == "restarting") return false;
            available = version;
            hash = lines[1];
            size = int.Parse(lines[2]);
            notes = lines.Length > 3 ? lines[3].Trim() : "";
            return true;
        }
    }

    // 1.0.3.0 -> 1.0.3, para compararla con las publicadas.
    static Version Trim(Version v) { return new Version(v.Major, v.Minor, v.Build); }

    public static string Status()
    {
        lock (gate)
            return "{\"current\":" + Quote(Current.ToString(3)) + ",\"available\":" + (available == null ? "null" : Quote(available.ToString(3)))
                + ",\"notes\":" + Quote(notes) + ",\"state\":" + Quote(state) + ",\"progress\":" + progress + ",\"error\":" + Quote(error) + "}";
    }

    // La persona ha pulsado el icono.
    public static void Install()
    {
        lock (gate)
        {
            if (available == null || state == "working" || state == "restarting") return;
            state = "working";
            progress = 0;
            error = "";
        }
        Thread thread = new Thread(delegate()
        {
            try
            {
                Download();
                Replace();
                lock (gate) state = "restarting";
                Thread.Sleep(1500); // para que la página llegue a verlo
                onReady();
            }
            catch (Exception e)
            {
                TryDelete(NewFile);
                lock (gate)
                {
                    state = "error";
                    error = e is UnauthorizedAccessException
                        ? "Windows no deja cambiar el programa en su carpeta. Muévelo a otra, por ejemplo Documentos, y vuelve a probar."
                        : e is WebException ? "No he podido descargar la actualización. Comprueba la conexión y vuelve a probar."
                            : e is InvalidDataException ? "La descarga no coincide con la versión publicada, así que no la he instalado. Prueba más tarde."
                                : "No he podido actualizar: " + e.Message;
                }
            }
        });
        thread.IsBackground = true;
        thread.Start();
    }

    static void Download()
    {
        if (size <= 0 || size > MaxProgramBytes) throw new InvalidDataException();
        using (SHA256 sha = SHA256.Create())
        {
            using (FileStream file = new FileStream(NewFile, FileMode.Create, FileAccess.Write))
            using (WebResponse response = Request(ProgramUrl(available)).GetResponse())
            using (Stream stream = response.GetResponseStream())
            {
                byte[] buffer = new byte[65536];
                int read;
                long total = 0;
                while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
                {
                    total += read;
                    if (total > size) throw new InvalidDataException();
                    file.Write(buffer, 0, read);
                    sha.TransformBlock(buffer, 0, read, null, 0);
                    progress = (int)(total * 100 / size);
                }
                sha.TransformFinalBlock(buffer, 0, 0);
                if (total != size) throw new InvalidDataException();
            }
            if (!BitConverter.ToString(sha.Hash).Replace("-", "").Equals(hash, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException();
        }
    }

    // Windows no deja borrar un programa en marcha, pero sí cambiarle el nombre.
    static void Replace()
    {
        // Otra ventana de la app puede seguir usando una copia aún más antigua: se aparta con otro nombre.
        if (File.Exists(OldFile) && !TryDelete(OldFile)) File.Move(OldFile, OldFile + "." + DateTime.Now.Ticks);
        File.Move(Program, OldFile);
        try { File.Move(NewFile, Program); }
        catch
        {
            File.Move(OldFile, Program);
            throw;
        }
    }

    // La versión nueva no arranca: vuelve la de antes.
    public static void Undo()
    {
        if (!File.Exists(OldFile)) return;
        TryDelete(Program);
        if (!File.Exists(Program)) File.Move(OldFile, Program);
    }

    // Restos de actualizaciones anteriores.
    static void CleanUp()
    {
        for (int i = 0; i < 5; i++)
        {
            bool left = false;
            try
            {
                foreach (string file in Directory.GetFiles(Path.GetDirectoryName(Program), Path.GetFileName(Program) + ".*"))
                    if (file.StartsWith(OldFile, StringComparison.OrdinalIgnoreCase) || file.Equals(NewFile, StringComparison.OrdinalIgnoreCase))
                        left |= !TryDelete(file);
            }
            catch { return; }
            if (!left) return;
            Thread.Sleep(3000);
        }
    }

    static bool TryDelete(string path)
    {
        try { File.Delete(path); return true; } catch { return false; }
    }

    static string Quote(string s)
    {
        StringBuilder b = new StringBuilder("\"");
        foreach (char c in s)
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        return b.Append('"').ToString();
    }
}
