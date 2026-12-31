// Saca los nombres en español y los iconos de los objetos de una instalación de NosTale (solo lee sus archivos)
// y crea datos\objetos.json y datos\iconos.png, que la app usa en lugar de pedirlos a NosBazar.
// Se compila y ejecuta con actualizar-datos.bat (C# 5).
// Formatos según el código de NosBazar (https://github.com/hatz2/nosbazar, licencia MIT).
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

static class ExtraerDatos
{
    const int Cell = 36; // lado de cada icono en la lámina (igual que ICON_CELL en bazar.js)

    static int Main(string[] args)
    {
        try
        {
            string game = args.Length > 0 && args[0] != "" ? args[0] : FindGame();
            if (game == null) throw new Exception("No encuentro NosTale. Indica su carpeta: actualizar-datos.bat \"D:\\Nostale\"");
            string data = Path.Combine(game, "NostaleData");
            Console.WriteLine("Leyendo " + data);

            Encoding latin = Encoding.GetEncoding(1252);
            Dictionary<string, string> names = ReadNames(latin.GetString(ReadText(Path.Combine(data, "NSlangData_ES.NOS"), "_code_es_Item.txt")));
            HashSet<int> notSellable = new HashSet<int>();
            SortedDictionary<int, KeyValuePair<string, int>> items = ReadItems(latin.GetString(ReadText(Path.Combine(data, "NSgtdData.NOS"), "Item.dat")), names, notSellable);
            if (items.Count < 1000) throw new Exception("Solo he reconocido " + items.Count + " objetos: puede que haya cambiado el formato del juego.");

            SortedDictionary<int, KeyValuePair<string, int>> mobs = ReadMobs(latin.GetString(ReadText(Path.Combine(data, "NSgtdData.NOS"), "monster.dat")),
                ReadNames(latin.GetString(ReadText(Path.Combine(data, "NSlangData_ES.NOS"), "_code_es_monster.txt"))));

            Directory.CreateDirectory("datos");
            HashSet<int> wanted = new HashSet<int>(items.Values.Select(i => i.Value));
            wanted.UnionWith(Enumerable.Range(6437, 34)); // los tatuajes (6437 a 6470), que son habilidades y no objetos
            List<int> icons = WriteIcons(Path.Combine(data, "NSipData.NOS"), wanted, @"datos\iconos.png");
            int cols = Columns(icons.Count);
            StringBuilder json = new StringBuilder();
            json.Append("{\"cols\":" + cols + ",\"rows\":" + Rows(icons.Count) + ",\"icons\":[" + string.Join(",", icons) + "],\n\"items\":{");
            json.Append(string.Join(",\n", items.Select(i => "\"" + i.Key + "\":[" + Quote(i.Value.Key) + "," + i.Value.Value + (notSellable.Contains(i.Key) ? ",1]" : "]"))));
            json.Append("},\n\"sps\":{" + string.Join(",", Specialists.Select(s => "\"" + s.Key + "\":" + s.Value)) + "}");
            json.Append(",\n\"partnerSps\":[" + string.Join(",", PartnerCards) + "]");
            json.Append(",\n\"mounts\":[" + string.Join(",", Mounts) + "]");
            json.Append(",\n\"mobs\":{" + string.Join(",\n", mobs.Select(m => "\"" + m.Key + "\":[" + Quote(m.Value.Key) + (m.Value.Value > 0 ? "," + m.Value.Value : "") + "]")));
            json.Append("}}\n");
            File.WriteAllText(@"datos\objetos.json", json.ToString(), new UTF8Encoding(false));
            Console.WriteLine(items.Count + " objetos (" + items.Keys.Count(k => !notSellable.Contains(k)) + " se pueden vender en el bazar) y " + icons.Count + " iconos guardados en la carpeta datos.");
            Console.WriteLine(Specialists.Count + " especialistas, " + PartnerCards.Count + " de compañero, " + Mounts.Count + " monturas, "
                + mobs.Values.Count(m => m.Value == 1) + " mascotas y " + mobs.Values.Count(m => m.Value == 2) + " compañeros.");
            return 0;
        }
        catch (Exception e)
        {
            Console.WriteLine("ERROR: " + e.Message);
            return 1;
        }
    }

    static int Columns(int count) { return (int)Math.Ceiling(Math.Sqrt(count)); }
    static int Rows(int count) { return (count + Columns(count) - 1) / Columns(count); }

    static string FindGame()
    {
        foreach (RegistryHive hive in new[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser })
            foreach (RegistryView view in new[] { RegistryView.Registry32, RegistryView.Registry64 })
                using (RegistryKey root = RegistryKey.OpenBaseKey(hive, view).OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"))
                {
                    if (root == null) continue;
                    foreach (string name in root.GetSubKeyNames())
                        using (RegistryKey app = root.OpenSubKey(name))
                        {
                            string folder = app == null ? null : app.GetValue("InstallLocation") as string;
                            if (string.IsNullOrEmpty(folder) || !"NosTale".Equals(app.GetValue("DisplayName") as string, StringComparison.OrdinalIgnoreCase)) continue;
                            if (Directory.Exists(Path.Combine(folder, "NostaleData"))) return folder;
                        }
                }
        return null;
    }

    // Archivo de texto dentro de un contenedor .NOS.
    static byte[] ReadText(string path, string wanted)
    {
        using (BinaryReader r = new BinaryReader(File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)))
        {
            int count = r.ReadInt32();
            for (int i = 0; i < count; i++)
            {
                r.ReadInt32();
                string name = Encoding.ASCII.GetString(r.ReadBytes(r.ReadInt32()));
                bool packed = r.ReadInt32() != 0;
                byte[] data = r.ReadBytes(r.ReadInt32());
                if (name.Equals(wanted, StringComparison.OrdinalIgnoreCase)) return packed ? Decode(data) : data;
            }
        }
        throw new Exception("No encuentro " + wanted + " en " + path);
    }

    static byte[] Decode(byte[] src)
    {
        byte[] table = { 0x00, 0x20, 0x2D, 0x2E, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x0A, 0x00 };
        MemoryStream output = new MemoryStream();
        int i = 0;
        while (i < src.Length)
        {
            byte b = src[i++];
            if (b == 0xFF) { output.WriteByte(0x0D); continue; }
            int n = b & 0x7F;
            if ((b & 0x80) != 0)
            {
                for (; n > 0 && i < src.Length; n -= 2)
                {
                    b = src[i++];
                    output.WriteByte(table[b >> 4]);
                    if (n <= 1) break;
                    byte low = table[b & 0x0F];
                    if (low == 0) break;
                    output.WriteByte(low);
                }
            }
            else for (; n > 0 && i < src.Length; n--) output.WriteByte((byte)(src[i++] ^ 0x33));
        }
        return output.ToArray();
    }

    static readonly char[] LineBreaks = { '\r', '\n' };

    static Dictionary<string, string> ReadNames(string text)
    {
        Dictionary<string, string> names = new Dictionary<string, string>();
        foreach (string line in text.Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            int tab = line.IndexOf('\t');
            if (tab > 0) names[line.Substring(0, tab).Trim()] = line.Substring(tab + 1).Replace("[n]", " ").Trim();
        }
        return names;
    }

    // Entradas que el juego guarda como objetos sin serlo: misiones, recompensas y habilidades de familia (por su nombre).
    static readonly Regex NotAnItem = new Regex(
        @"^\[(Diari[oa]|Semanal|Mensual|Hardcore)|^(Derrota|Derrotar|Completar|Alcanzar|Ganar|Poseer) |^Aumentar a \d|^Nivel de familia \d"
        + @"|^\d+ (XPF|PB)$|^Pase batalla nivel|^NosJoyas \d|^Recompensa (de|por) "
        + @"|^(Aumento|Aumentar|Aumenta|Mayor (resistencia|probabilidad)|Potenciación de|Potenciador de|Reducción del?|Costes reducidos|Resistencia y HP|XPF aumentada) "
        + @"|^Efecto (mejorado|aleatorio|"")|^Almacén familiar \(|^Llenar la barra|^Probabilidad de no|^Protección de un efecto|^Bloqueo de efectos negativos|^No utilizar$");
    // Se parecen a los anteriores, pero sí se venden.
    static readonly Regex RealItem = new Regex(@"^Potenciador de XPF \(");
    const int TimeSpaceIcon = 1800; // icono de los Time-space de misión

    // index: los datos de INDEX (bolsa, tipo, subtipo, hueco, icono).
    static bool IsPseudoItem(string name, string[] index)
    {
        if (index[1] != "1") return false; // solo están en la bolsa principal
        if (index[2] == "3") return true;  // cosas del mapa: palancas, botones, baúles, efectos
        if (index[2] == "8") return true;  // cosas que se recogen en misiones
        return index[5] == TimeSpaceIcon.ToString() || (NotAnItem.IsMatch(name) && !RealItem.IsMatch(name));
    }

    // Lo que puede ir dentro de un portatarjetas o de una perla de montura.
    static readonly SortedDictionary<int, int> Specialists = new SortedDictionary<int, int>(); // tarjeta -> aspecto (da el tipo en el bazar)
    static readonly List<int> PartnerCards = new List<int>();
    static readonly List<int> Mounts = new List<int>();

    // Mascotas y compañeros van en la tabla de monstruos: número -> (nombre, 1 mascota, 2 compañero o 0 el resto).
    // La distinción sale de RACE y PETINFO, contrastada con perlas reales del bazar; el juego no la da de otra forma.
    static SortedDictionary<int, KeyValuePair<string, int>> ReadMobs(string text, Dictionary<string, string> names)
    {
        SortedDictionary<int, KeyValuePair<string, int>> mobs = new SortedDictionary<int, KeyValuePair<string, int>>();
        int vnum = 0;
        string name = null, race = "";
        foreach (string line in text.Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            string[] p = line.Split(new[] { '\t', ' ' }, StringSplitOptions.RemoveEmptyEntries);
            if (p.Length < 2) continue;
            if (p[0] == "VNUM") { vnum = int.Parse(p[1]); name = null; race = ""; }
            else if (p[0] == "NAME") names.TryGetValue(p[1], out name);
            else if (p[0] == "RACE") race = p[1];
            else if (p[0] == "PETINFO" && p.Length > 5 && !string.IsNullOrEmpty(name))
            {
                bool trained = p[2] != "0" || p[3] != "0";
                int kind = race == "3" && trained ? 2 : p[5] != "0" || (race == "2" && trained) ? 1 : 0;
                mobs[vnum] = new KeyValuePair<string, int>(name.Replace('^', ' '), kind);
            }
        }
        return mobs;
    }

    // Cada objeto: número -> (nombre, icono). Aparte, los que el juego no deja vender (casilla 3 de FLAG) ni comerciar (la 5):
    // comprobado con anuncios reales, ninguno de los marcados aparece en el bazar.
    static SortedDictionary<int, KeyValuePair<string, int>> ReadItems(string text, Dictionary<string, string> names, HashSet<int> notSellable)
    {
        SortedDictionary<int, KeyValuePair<string, int>> items = new SortedDictionary<int, KeyValuePair<string, int>>();
        int vnum = 0;
        string name = null;
        bool mainBag = false;
        foreach (string line in text.Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            string[] p = line.Split(new[] { '\t', ' ' }, StringSplitOptions.RemoveEmptyEntries);
            if (p.Length < 2) continue;
            if (p[0] == "VNUM") { vnum = int.Parse(p[1]); name = null; mainBag = false; }
            else if (p[0] == "DATA" && mainBag && p[1] == "1000") Mounts.Add(vnum);
            else if (p[0] == "FLAG" && p.Length > 6 && (p[4] == "1" || p[6] == "1")) notSellable.Add(vnum);
            else if (p[0] == "NAME") names.TryGetValue(p[1], out name);
            else if (p[0] == "INDEX" && p.Length > 5 && vnum > 0 && !string.IsNullOrEmpty(name))
            {
                items[vnum] = new KeyValuePair<string, int>(name, int.Parse(p[5]));
                if (IsPseudoItem(name, p)) notSellable.Add(vnum);
                mainBag = p[1] == "1" && p[2] == "4";
                bool card = (p[1] == "0" || p[1] == "4" || p[1] == "8") && p[2] == "4" && p.Length > 6;
                if (card && p[3] == "4") PartnerCards.Add(vnum);
                else if (card && (p[3] == "0" || p[3] == "1")) Specialists[vnum] = int.Parse(p[6]);
            }
        }
        return items;
    }

    // Todos los iconos usados, en una sola imagen. Devuelve sus números en el orden en que están colocados.
    static List<int> WriteIcons(string path, HashSet<int> wanted, string output)
    {
        SortedDictionary<int, Bitmap> icons = new SortedDictionary<int, Bitmap>();
        using (BinaryReader r = new BinaryReader(File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)))
        {
            r.BaseStream.Position = 0x10;
            int count = r.ReadInt32();
            r.ReadByte();
            int[] ids = new int[count];
            int[] offsets = new int[count];
            for (int i = 0; i < count; i++) { ids[i] = r.ReadInt32(); offsets[i] = r.ReadInt32(); }
            for (int i = 0; i < count; i++)
            {
                if (!wanted.Contains(ids[i])) continue;
                r.BaseStream.Position = offsets[i] + 8; // fecha y tamaño
                int size = r.ReadInt32();
                bool packed = r.ReadByte() != 0;
                byte[] raw = r.ReadBytes(size);
                Bitmap icon = ReadIcon(packed ? Inflate(raw) : raw);
                if (icon != null) icons[ids[i]] = icon;
            }
        }
        int cols = Columns(icons.Count);
        Dictionary<string, int> sizes = new Dictionary<string, int>();
        using (Bitmap sheet = new Bitmap(cols * Cell, Rows(icons.Count) * Cell, PixelFormat.Format32bppArgb))
        {
            using (Graphics g = Graphics.FromImage(sheet))
            {
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.Half;
                int n = 0;
                foreach (Bitmap icon in icons.Values)
                {
                    string key = icon.Width + "x" + icon.Height;
                    sizes[key] = (sizes.ContainsKey(key) ? sizes[key] : 0) + 1;
                    // Los que no miden 36x36 se encajan en su casilla, centrados.
                    float scale = Math.Min(1f, (float)Cell / Math.Max(icon.Width, icon.Height));
                    int w = Math.Max(1, (int)(icon.Width * scale)), h = Math.Max(1, (int)(icon.Height * scale));
                    g.DrawImage(icon, new Rectangle(n % cols * Cell + (Cell - w) / 2, n / cols * Cell + (Cell - h) / 2, w, h));
                    icon.Dispose();
                    n++;
                }
            }
            sheet.Save(output, ImageFormat.Png);
        }
        Console.WriteLine("Tamaños de icono: " + string.Join(", ", sizes.Select(s => s.Key + " (" + s.Value + ")")));
        return icons.Keys.ToList();
    }

    static byte[] Inflate(byte[] raw)
    {
        using (DeflateStream z = new DeflateStream(new MemoryStream(raw, 2, raw.Length - 2), CompressionMode.Decompress)) // sin la cabecera zlib
        using (MemoryStream output = new MemoryStream())
        {
            z.CopyTo(output);
            return output.ToArray();
        }
    }

    static Bitmap ReadIcon(byte[] d)
    {
        if (d.Length < 13) return null;
        int w = BitConverter.ToUInt16(d, 1), h = BitConverter.ToUInt16(d, 3);
        if (w == 0 || h == 0 || d.Length < 13 + w * h * 2) return null;
        byte[] px = new byte[w * h * 4]; // ARGB4444 -> BGRA
        for (int i = 0; i < w * h; i++)
        {
            int gb = d[13 + 2 * i], ar = d[14 + 2 * i];
            px[4 * i] = (byte)((gb & 15) * 17);
            px[4 * i + 1] = (byte)((gb >> 4) * 17);
            px[4 * i + 2] = (byte)((ar & 15) * 17);
            px[4 * i + 3] = (byte)((ar >> 4) * 17);
        }
        Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        BitmapData bits = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        Marshal.Copy(px, 0, bits.Scan0, px.Length);
        bmp.UnlockBits(bits);
        return bmp;
    }

    static string Quote(string s)
    {
        StringBuilder b = new StringBuilder("\"");
        foreach (char c in s)
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 32) b.Append(' ');
            else b.Append(c);
        return b.Append('"').ToString();
    }
}
