// Prepara una versión nueva para publicarla en GitHub Releases. Se compila y ejecuta con publicar.bat (C# 5).
//   (sin argumentos)                              todo el proceso
//   clave                                         solo crea la clave de firma, si no existe
//   firmar <exe> <versión> <carpeta> <novedades>  solo firma un .exe ya compilado
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

static class Publicar
{
    const string VersionFile = @"exe\Version.cs";
    const string ChangesFile = @"datos\cambios.txt"; // lo pendiente de publicar va bajo "# próxima"
    const string RepositoryFile = @"exe\repositorio.txt";
    const string PublicKeyFile = @"exe\clave-publica.xml";

    // Fuera de la carpeta del proyecto, para no compartirla sin querer.
    static readonly string PrivateKeyFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
        "BazarNosTale-clave", "clave-privada.xml");

    static int Main(string[] args)
    {
        try
        {
            if (args.Length == 1 && args[0] == "clave") { EnsureKey(); return 0; }
            if (args.Length == 5 && args[0] == "firmar") { Sign(args[1], args[2], args[3], args[4]); return 0; }
            Publish();
            return 0;
        }
        catch (Exception e)
        {
            Console.WriteLine();
            Console.WriteLine("ERROR: " + e.Message);
            return 1;
        }
    }

    static void Publish()
    {
        EnsureKey();
        string repository = AskRepository();

        string source = File.ReadAllText(VersionFile);
        Match match = Regex.Match(source, @"AssemblyVersion\(""(\d+)\.(\d+)\.(\d+)");
        if (!match.Success) throw new Exception("No entiendo la versión de " + VersionFile);
        string old = match.Groups[1].Value + "." + match.Groups[2].Value + "." + match.Groups[3].Value;
        string next = match.Groups[1].Value + "." + match.Groups[2].Value + "." + (int.Parse(match.Groups[3].Value) + 1);

        // Si la versión del código aún no está publicada, se propone esa misma.
        string prepared = PublishedVersion(repository) ?? PreparedVersion();
        bool pending = prepared != null && Version.Parse(old) > Version.Parse(prepared);
        if (pending) next = old;

        Console.WriteLine("Última versión: " + (pending ? prepared : old));
        Console.Write("Versión nueva [" + next + "]: ");
        string typed = (Console.ReadLine() ?? "").Trim();
        if (typed != "") next = typed;
        if (!Regex.IsMatch(next, @"^\d{1,4}\.\d{1,4}\.\d{1,4}$") || Version.Parse(next) <= Version.Parse(pending ? prepared : old))
            throw new Exception("La versión debe tener la forma 1.2.3 y ser mayor que " + (pending ? prepared : old) + ".");
        string changes = File.ReadAllText(ChangesFile);
        string summary = Summary(changes, next);
        Console.WriteLine();
        if (summary == "") Console.WriteLine("AVISO: no hay nada apuntado bajo «# próxima» ni «# " + next + "» en " + ChangesFile + ": la app no enseñará novedades.");
        else Console.WriteLine("Cambios apuntados para esta versión: " + summary);
        Console.Write("Novedades para la notificación, en una línea" + (summary == "" ? ": " : " [Intro: las de arriba]: "));
        string notes = (Console.ReadLine() ?? "").Trim();
        if (notes == "") notes = summary;

        File.WriteAllText(VersionFile, source.Replace(match.Value, "AssemblyVersion(\"" + next), new UTF8Encoding(false));
        File.WriteAllText(ChangesFile, NextTitle("próxima").Replace(changes, "# " + next), new UTF8Encoding(false));
        string folder = Path.GetFullPath("publicar");
        try
        {
            ProcessStartInfo compile = new ProcessStartInfo("cmd.exe", "/c .\\compilar.bat auto");
            compile.UseShellExecute = false;
            using (Process process = Process.Start(compile))
            {
                process.WaitForExit();
                if (process.ExitCode != 0) throw new Exception("No se ha podido compilar; no se ha cambiado la versión.");
            }
            Sign("Mecapoluto.exe", next, folder, notes);
        }
        catch
        {
            File.WriteAllText(VersionFile, source, new UTF8Encoding(false));
            File.WriteAllText(ChangesFile, changes, new UTF8Encoding(false));
            throw;
        }

        string url = "https://github.com/" + repository + "/releases/new?tag=v" + next + "&title=" + Uri.EscapeDataString("Versión " + next)
            + "&body=" + Uri.EscapeDataString(notes);
        Console.WriteLine();
        Console.WriteLine("Versión " + next + " preparada. Falta publicarla en la página que se abre ahora:");
        Console.WriteLine("  1. Arrastra al recuadro «Attach binaries» los TRES archivos de la carpeta publicar:");
        Console.WriteLine("     Mecapoluto.exe, BazarNosTale.exe (el mismo, para quien tiene la app antigua) y version.txt");
        Console.WriteLine("  2. Espera a que terminen de subir y pulsa «Publish release».");
        Console.WriteLine("No cambies la etiqueta (v" + next + "): la app la usa para descargarla.");
        Console.WriteLine();
        Console.WriteLine("La app de los demás lo verá en unos 30 minutos, o al abrirla.");
        Process.Start("explorer.exe", "\"" + folder + "\"");
        Process.Start(url);
    }

    static Regex NextTitle(string name) { return new Regex("^# " + Regex.Escape(name) + @"[ \t]*(?=\r?$)", RegexOptions.Multiline); }

    // Los cambios de "# próxima", o los ya apuntados con el número de la versión, en una línea que quepa en la notificación.
    static string Summary(string changes, string next)
    {
        Match title = NextTitle("próxima").Match(changes);
        if (!title.Success) title = NextTitle(next).Match(changes);
        if (!title.Success) return "";
        string text = "";
        foreach (string line in changes.Substring(title.Index + title.Length).Split((char)10))
        {
            if (line.StartsWith("# ")) break;
            if (line.StartsWith("- ")) text += (text == "" ? "" : " ") + line.Substring(2).Trim();
        }
        return text.Length > 180 ? text.Substring(0, 179).TrimEnd() + "…" : text;
    }

    // La última publicada en GitHub, o null si no hay ninguna o no hay conexión.
    static string PublishedVersion(string repository)
    {
        try
        {
            ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072; // TLS 1.2
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create("https://github.com/" + repository + "/releases/latest/download/version.txt");
            request.UserAgent = "Mecapoluto";
            request.Timeout = request.ReadWriteTimeout = 15000;
            using (WebResponse response = request.GetResponse())
            using (StreamReader reader = new StreamReader(response.GetResponseStream()))
            {
                reader.ReadLine(); // la firma
                string version = (reader.ReadLine() ?? "").Trim();
                return Regex.IsMatch(version, @"^\d{1,4}\.\d{1,4}\.\d{1,4}$") ? version : null;
            }
        }
        catch (WebException) { return null; }
        catch (IOException) { return null; }
    }

    // La última que se preparó en la carpeta publicar, o null si no hay ninguna.
    static string PreparedVersion()
    {
        const string file = @"publicar\version.txt";
        if (!File.Exists(file)) return null;
        string[] lines = File.ReadAllLines(file);
        return lines.Length > 1 && Regex.IsMatch(lines[1], @"^\d{1,4}\.\d{1,4}\.\d{1,4}$") ? lines[1] : null;
    }

    static string AskRepository()
    {
        string repository = File.Exists(RepositoryFile) ? File.ReadAllText(RepositoryFile).Trim() : "";
        while (!Regex.IsMatch(repository, @"^[\w.-]+/[\w.-]+$"))
        {
            Console.WriteLine("¿En qué repositorio de GitHub se publica? Tiene que ser público. Ejemplo: usuario/bazar-nostale");
            Console.Write("Repositorio: ");
            string line = Console.ReadLine();
            if (line == null) throw new Exception("Falta el repositorio.");
            repository = Regex.Replace(line.Trim(), @"^https?://github\.com/|(\.git)?/?$", "");
        }
        File.WriteAllText(RepositoryFile, repository);
        return repository;
    }

    static void EnsureKey()
    {
        if (File.Exists(PrivateKeyFile))
        {
            // La pública siempre sale de la privada: así no pueden dejar de coincidir.
            using (RSACryptoServiceProvider rsa = LoadKey()) WritePublic(rsa);
            return;
        }
        // Si ya hay una pública repartida, otra clave dejaría sin actualizaciones a quien tenga la app.
        if (File.Exists(PublicKeyFile) && File.ReadAllText(PublicKeyFile).Contains("<Modulus>"))
            throw new Exception("Falta la clave privada (" + PrivateKeyFile + "). Recupérala de tu copia: sin ella, quien ya tiene la app no podrá actualizarla.");
        using (RSACryptoServiceProvider rsa = new RSACryptoServiceProvider(3072))
        {
            rsa.PersistKeyInCsp = false;
            Directory.CreateDirectory(Path.GetDirectoryName(PrivateKeyFile));
            File.WriteAllText(PrivateKeyFile, rsa.ToXmlString(true));
            WritePublic(rsa);
        }
        Console.WriteLine("Clave de firma creada en " + PrivateKeyFile);
        Console.WriteLine("Haz una copia y no se la pases a nadie.");
    }

    static void WritePublic(RSACryptoServiceProvider rsa) { File.WriteAllText(PublicKeyFile, rsa.ToXmlString(false)); }

    static RSACryptoServiceProvider LoadKey()
    {
        RSACryptoServiceProvider rsa = new RSACryptoServiceProvider();
        rsa.PersistKeyInCsp = false;
        rsa.FromXmlString(File.ReadAllText(PrivateKeyFile));
        return rsa;
    }

    static void Sign(string program, string version, string folder, string notes)
    {
        byte[] data = File.ReadAllBytes(program);
        string hash;
        using (SHA256 sha = SHA256.Create()) hash = BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "").ToLowerInvariant();
        byte[] body = Encoding.UTF8.GetBytes(version + "\n" + hash + "\n" + data.Length + "\n" + notes);
        string signature;
        using (RSACryptoServiceProvider rsa = LoadKey()) signature = Convert.ToBase64String(rsa.SignData(body, "SHA256"));
        Directory.CreateDirectory(folder);
        File.WriteAllBytes(Path.Combine(folder, "Mecapoluto.exe"), data);
        File.WriteAllBytes(Path.Combine(folder, "BazarNosTale.exe"), data); // las versiones anteriores al cambio de nombre descargan este
        using (FileStream file = File.Create(Path.Combine(folder, "version.txt")))
        {
            byte[] first = Encoding.ASCII.GetBytes(signature + "\n");
            file.Write(first, 0, first.Length);
            file.Write(body, 0, body.Length);
        }
    }
}
