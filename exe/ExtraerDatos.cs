// Saca los nombres en español y los iconos de los objetos de una instalación de NosTale (solo lee sus archivos)
// y crea datos\objetos.json y datos\iconos.png, que la app usa en lugar de pedirlos a NosBazar,
// datos\dano.json, con los monstruos, especialistas, equipo y habilidades del simulador de daño,
// y datos\fichas.json, con las estadísticas, los efectos, la descripción y los monstruos que sueltan cada objeto.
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
            string tables = Path.Combine(data, "NSgtdData.NOS"), lang = Path.Combine(data, "NSlangData_ES.NOS");
            List<string> enemies = ReadEnemies(latin.GetString(ReadText(tables, "monster.dat")), ReadNames(latin.GetString(ReadText(lang, "_code_es_monster.txt"))));
            List<string> skills = ReadSkills(latin.GetString(ReadText(tables, "Skill.dat")), ReadNames(latin.GetString(ReadText(lang, "_code_es_Skill.txt"))));
            List<string> cards = ReadCards(latin.GetString(ReadText(tables, "Item.dat")), names);
            List<string> gear = ReadGear(latin.GetString(ReadText(tables, "Item.dat")), names);
            File.WriteAllText(@"datos\dano.json", "{\"monsters\":[\n" + string.Join(",\n", enemies) + "],\n\"cards\":[\n" + string.Join(",\n", cards)
                + "],\n\"gear\":[\n" + string.Join(",\n", gear)
                + "],\n\"skills\":[\n" + string.Join(",\n", skills) + "]}\n", new UTF8Encoding(false));
            Console.WriteLine(enemies.Count + " monstruos, " + cards.Count + " especialistas, " + gear.Count + " piezas de equipo y " + skills.Count + " habilidades para el simulador de daño.");
            int sheets = WriteSheets(tables, lang, latin, names, @"datos\fichas.json");
            Console.WriteLine(sheets + " fichas de objetos.");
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

    // Las fichas de un archivo de datos: cada clave con sus líneas, ya partidas (la clave va en la posición 0).
    static IEnumerable<Dictionary<string, List<string[]>>> Records(string text)
    {
        Dictionary<string, List<string[]>> record = null;
        foreach (string line in text.Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            string[] p = line.Split(new[] { '\t', ' ' }, StringSplitOptions.RemoveEmptyEntries);
            if (p.Length < 2) continue;
            if (p[0] == "VNUM")
            {
                if (record != null) yield return record;
                record = new Dictionary<string, List<string[]>>();
            }
            if (record == null) continue;
            if (!record.ContainsKey(p[0])) record[p[0]] = new List<string[]>();
            record[p[0]].Add(p);
        }
        if (record != null) yield return record;
    }

    static int Number(Dictionary<string, List<string[]>> record, string key, int at)
    {
        int value;
        return record.ContainsKey(key) && record[key][0].Length > at && int.TryParse(record[key][0][at], out value) ? value : 0;
    }

    static string NameOf(Dictionary<string, List<string[]>> record, Dictionary<string, string> names)
    {
        string name;
        return record.ContainsKey("NAME") && names.TryGetValue(record["NAME"][0][1], out name) ? name.Replace('^', ' ').Trim() : "";
    }

    // Monstruos: [número, nombre, nivel, nivel de héroe, raza, tipo, elemento, resistencias a fuego, agua, luz y tinieblas,
    // nivel, defensas de cerca, de lejos y mágica y mejora de su armadura, 1 si es jefe de mapa, HP de más].
    // Los repetidos (mismo nombre y mismos datos) salen una sola vez.
    static List<string> ReadEnemies(string text, Dictionary<string, string> names)
    {
        List<string> list = new List<string>();
        HashSet<string> seen = new HashSet<string>();
        foreach (Dictionary<string, List<string[]>> r in Records(text))
        {
            string name = NameOf(r, names);
            int level = Number(r, "LEVEL", 1), race = Number(r, "RACE", 1);
            if (name == "" || level == 0 || race > 8) continue;
            string row = Quote(name) + "," + string.Join(",", new[] { level, Number(r, "RACE", 3), race, Number(r, "RACE", 2), Number(r, "ATTRIB", 1),
                Number(r, "ATTRIB", 3), Number(r, "ATTRIB", 4), Number(r, "ATTRIB", 5), Number(r, "ATTRIB", 6),
                Number(r, "ARMOR", 1), Number(r, "ARMOR", 2), Number(r, "ARMOR", 3), Number(r, "ARMOR", 4), Number(r, "AINFO", 2),
                (Number(r, "ETC", 1) & 0x40000000) != 0 ? 1 : 0, Number(r, "HP/MP", 1) });
            if (seen.Add(row)) list.Add("[" + Number(r, "VNUM", 1) + "," + row + "]");
        }
        return list;
    }

    // Dueño que llevan en Skill.dat las habilidades de una tarjeta, según su aspecto. La diferencia baja porque hay aspectos sin tarjeta.
    // Contrastado con las habilidades que da nosapki.com a cada una: al salir especialistas nuevas, hay que comprobarlo.
    static int SkillOwner(int look)
    {
        return look + (look < 30 ? 31 : look < 37 ? 30 : look < 44 ? 28 : look < 50 ? 27 : 26);
    }
    const int FlameDruid = 70; // el druida flamígero tiene dos juegos de habilidades, el 70 y el 71

    // Tarjetas de especialista de personaje: [número, nombre, dueño de sus habilidades, clases (bits)].
    static List<string> ReadCards(string text, Dictionary<string, string> names)
    {
        List<string> list = new List<string>();
        foreach (Dictionary<string, List<string[]>> r in Records(text))
        {
            int vnum = Number(r, "VNUM", 1);
            if (Specialists.ContainsKey(vnum) && Number(r, "TYPE", 2) > 0)
                list.Add("[" + vnum + "," + Quote(NameOf(r, names)) + "," + SkillOwner(Specialists[vnum]) + "," + Number(r, "TYPE", 2) + "]");
        }
        return list;
    }

    // Efectos del equipo que influyen en el daño a monstruos, «tipo.subtipo»; golpe.js dice qué hace cada uno.
    static readonly Regex UsefulEffect = new Regex(@"^(3\.[0-4]|4\.4|5\.[0-2]|7\.[0-4]|8\.[01]|10\.4|14\.[0-4]|17\.0|24\.0|44\.1|49\.3|84\.0|86\.2|90\.[13]|93\.[0-4]|96\.[0-2]|99\.[0-4]|100\.[0-3]|101\.[01]|102\.[0-3]|103\.[0-3]|123\.4|128\.2|131\.0)$");
    const int TitleSlot = 18, TitleIcon = 4143; // los títulos no tienen hueco en el juego: se reconocen por sus dos iconos
    static readonly Regex Duration = new Regex(@"\s\((\d+\s*d\w+|permanente)\)$");
    // Huecos del equipo por cada bolsa de INDEX: el número del juego y los que no son de objetos normales se saltan.
    static readonly HashSet<string> GearSlots = new HashSet<string> { "0/0", "0/5", "1/1", "2/2", "2/3", "2/4", "2/9", "2/13", "2/14", "2/15", "2/16", "3/6", "3/7", "3/8", "3/10", "3/11", "3/17" };

    // Equipo: [número, nombre, hueco, clases (bits), 1 si es de héroe, datos, efectos]. Datos de las armas: nivel, daño mínimo y máximo sin rareza,
    // % de crítico y % de daño crítico; de las hadas: elemento y % de base; del resto: nivel. Cada efecto: [tipo, subtipo, valor, segundo valor], con los valores por 4.
    // Los que solo cambian en lo que duran (30 días, permanente…) salen una vez.
    static List<string> ReadGear(string text, Dictionary<string, string> names)
    {
        List<string> list = new List<string>();
        HashSet<string> seen = new HashSet<string>();
        foreach (Dictionary<string, List<string[]>> r in Records(text))
        {
            string name = Duration.Replace(NameOf(r, names), "");
            if (name == "" || !r.ContainsKey("INDEX") || r["INDEX"][0].Length < 6) continue;
            bool title = Number(r, "INDEX", 1) == 1 && Number(r, "INDEX", 2) == 7 && (Number(r, "INDEX", 5) == TitleIcon || Number(r, "INDEX", 5) == TitleIcon + 1);
            if (Number(r, "INDEX", 1) == 1 && !title) continue;
            int slot = title ? TitleSlot : Number(r, "INDEX", 4), classes = Number(r, "TYPE", 2);
            if (!title && !GearSlots.Contains(Number(r, "INDEX", 2) + "/" + slot)) continue;
            bool arm = slot == 0 || slot == 5;
            if (arm && classes == 0) continue; // casas y otras cosas que comparten hueco con las armas
            List<string> effects = new List<string>();
            string[] b = r.ContainsKey("BUFF") ? r["BUFF"][0] : new string[0];
            for (int i = 1; i + 4 < b.Length; i += 5)
                if (UsefulEffect.IsMatch(b[i] + "." + b[i + 3])) effects.Add("[" + b[i] + "," + b[i + 3] + "," + b[i + 1] + "," + b[i + 2] + "]");
            int[] data = arm ? new[] { Number(r, "DATA", 1), Number(r, "DATA", 2), Number(r, "DATA", 3), Number(r, "DATA", 5), Number(r, "DATA", 6) }
                : slot == 10 ? new[] { Number(r, "DATA", 1), Number(r, "DATA", 2) } : new[] { slot < 10 ? Number(r, "DATA", 1) : 0 };
            string row = Quote(name) + "," + slot + "," + (classes == 0 ? 31 : classes) + "," + Number(r, "FLAG", 21) + ",[" + string.Join(",", data) + "],[" + string.Join(",", effects) + "]";
            if (seen.Add(row)) list.Add("[" + Number(r, "VNUM", 1) + "," + row + "]");
        }
        return list;
    }

    // ---------------------------------------------------------------- fichas de objeto
    // Qué es cada objeto; ficha.js tiene los nombres de estos números. -1: no es un objeto de verdad.
    static int Kind(Dictionary<string, List<string[]>> r, string name)
    {
        string[] index = r["INDEX"][0];
        if (name == "" || name == "?" || name == "No utilizar" || IsPseudoItem(name, index)) return -1;
        int bag = Number(r, "INDEX", 1), type = Number(r, "INDEX", 2), sub = Number(r, "INDEX", 3), slot = Number(r, "INDEX", 4), icon = Number(r, "INDEX", 5);
        if (bag == 0 || bag == 4 || bag == 8)
        {
            if (type == 0) return Number(r, "TYPE", 2) == 0 ? 27 : slot == 0 ? 0 : 1;
            if (type == 1) return 2;
            if (type == 2 || type == 3)
                switch (slot)
                {
                    case 2: return 3; case 3: return 4; case 4: return 5; case 9: return 6; case 6: return 7; case 7: return 8; case 8: return 9;
                    case 10: return 10; case 11: return 11; case 17: return 12; case 13: return 13; case 14: return 14; case 15: return 15; case 16: return 16;
                    default: return 27;
                }
            return type == 4 ? (sub == 4 ? 18 : 17) : type == 5 ? 19 : type == 6 ? 20 : 27;
        }
        if (bag == 1 && type == 7 && (icon == TitleIcon || icon == TitleIcon + 1)) return 23;
        if (bag == 1 && type == 4 && Number(r, "DATA", 1) == 1000) return 26;
        if ((bag == 1 || bag == 9) && type == 5 || (bag == 2 || bag == 10) && (type == 1 || type == 2)) return 21;
        if (bag == 2 && type == 3) return 24;
        if (bag == 3) return 25;
        return bag == 1 && (type == 1 || type == 2) || bag == 2 && (type == 0 || type == 5) ? 22 : 27;
    }

    // Efectos que no dicen nada: su frase no explica qué hacen.
    static readonly HashSet<string> EmptyEffects = new HashSet<string> { "25.1", "25.3", "17.2" };
    // Los que nombran otra cosa del juego: qué valor es (1 o 2) y si es un efecto (c) o un monstruo (m).
    static readonly Dictionary<string, string> NamedEffects = new Dictionary<string, string> { { "24.2", "2c" }, { "25.0", "2c" }, { "86.1", "2c" }, { "95.1", "2c" }, { "95.2", "2c" }, { "95.4", "2c" }, { "128.3", "1c" }, { "26.2", "2m" }, { "104.2", "2m" } };
    static readonly string[] WrongElement = { null, null, "al agua", "a la luz", "a las tinieblas" }; // 14.2 a 14.4: el cliente español dice siempre «al fuego»

    // { "textos": las frases de los efectos, con %s donde va cada valor; "mobs": [nombre, nivel, nivel de héroe];
    //   "fichas": número -> [qué es, nivel, 1 si es de héroe, clases (bits), datos, efectos, descripción, precio, monstruos] }
    // Datos de las armas: daño mínimo y máximo, acierto, % de crítico y de daño crítico; de lo que protege: defensas de cerca, de lejos y mágica, esquivar y resistencias;
    // de las joyas: nivel y número de opciones; de las hadas: elemento y %; de los amuletos: duración en décimas de segundo; de lo que se toma: HP y MP.
    // Cada efecto: [frase, valores]. Monstruos: [monstruo, probabilidad en milésimas de %, cantidad].
    static int WriteSheets(string tables, string lang, Encoding latin, Dictionary<string, string> names, string output)
    {
        Func<string, string, string> read = (file, entry) => latin.GetString(ReadText(file, entry));
        Dictionary<string, string> mobNames = ReadNames(read(lang, "_code_es_monster.txt")), cardNames = ReadNames(read(lang, "_code_es_Card.txt")), phrases = ReadNames(read(lang, "_code_es_BCard.txt"));
        string itemText = read(tables, "Item.dat"), mobText = read(tables, "monster.dat");
        Dictionary<int, string> cards = new Dictionary<int, string>(), mobs = new Dictionary<int, string>();
        foreach (Dictionary<string, List<string[]>> r in Records(read(tables, "Card.dat"))) cards[Number(r, "VNUM", 1)] = NameOf(r, cardNames);
        Dictionary<int, Dictionary<string, List<string[]>>> effectTypes = new Dictionary<int, Dictionary<string, List<string[]>>>();
        foreach (Dictionary<string, List<string[]>> r in Records(read(tables, "BCard.dat"))) effectTypes[Number(r, "VNUM", 1)] = r;

        List<string> mobList = new List<string>();
        Dictionary<string, int> mobAt = new Dictionary<string, int>();
        Dictionary<int, List<string>> drops = new Dictionary<int, List<string>>();
        foreach (Dictionary<string, List<string[]>> r in Records(mobText))
        {
            string name = NameOf(r, mobNames);
            mobs[Number(r, "VNUM", 1)] = name;
            if (name == "" || !r.ContainsKey("ITEM")) continue;
            string row = "[" + Quote(name) + "," + Number(r, "LEVEL", 1) + "," + Number(r, "RACE", 3) + "]";
            string[] item = r["ITEM"][0];
            for (int i = 1; i + 2 < item.Length; i += 3)
            {
                int vnum = int.Parse(item[i]);
                if (vnum <= 0 || int.Parse(item[i + 1]) <= 0) continue;
                if (!mobAt.ContainsKey(row)) { mobAt[row] = mobList.Count; mobList.Add(row); }
                if (!drops.ContainsKey(vnum)) drops[vnum] = new List<string>();
                string drop = "[" + mobAt[row] + "," + item[i + 1] + "," + item[i + 2] + "]";
                if (!drops[vnum].Contains(drop)) drops[vnum].Add(drop);
            }
        }

        Dictionary<string, string> descriptions = Descriptions(itemText, read(lang, "_code_es_Item.txt"));
        List<string> texts = new List<string>();
        Dictionary<string, int> textAt = new Dictionary<string, int>();
        List<string> sheets = new List<string>();
        foreach (Dictionary<string, List<string[]>> r in Records(itemText))
        {
            if (!r.ContainsKey("INDEX") || r["INDEX"][0].Length < 6) continue;
            int vnum = Number(r, "VNUM", 1), kind = Kind(r, NameOf(r, names));
            if (kind < 0) continue;
            List<string> effects = new List<string>();
            string[] b = r.ContainsKey("BUFF") ? r["BUFF"][0] : new string[0];
            for (int i = 1; i + 4 < b.Length; i += 5)
            {
                int type = int.Parse(b[i]), first = int.Parse(b[i + 1]), second = int.Parse(b[i + 2]), sub = int.Parse(b[i + 3]);
                string key = type + "." + sub, text;
                if (type <= 0 || EmptyEffects.Contains(key) || !effectTypes.ContainsKey(type)) continue;
                Dictionary<string, List<string[]>> shape = effectTypes[type];
                string line = "LIST" + (sub + 1) + "-" + (first < 0 ? 2 : 1);
                if (!shape.ContainsKey(line) || !phrases.TryGetValue(shape[line][0][1], out text) || text == "") continue;
                text = text.Replace("#13#10", " ").Replace("%%", "%").Replace("  ", " ").Trim();
                if (type == 14 && sub > 1) text = text.Replace("al fuego", WrongElement[sub]);
                string[] values = { Math.Abs(first / 4).ToString(), Math.Abs(second / 4).ToString() };
                string named;
                if (NamedEffects.TryGetValue(key, out named))
                {
                    int at = named[0] - '1';
                    Dictionary<int, string> from = named[1] == 'c' ? cards : mobs;
                    string found;
                    if (!from.TryGetValue(int.Parse(values[at]), out found) || found == "") continue;
                    values[at] = Quote(found);
                }
                if (text.StartsWith("[%s]")) Array.Reverse(values); // aquí el nombre va delante
                int count = Regex.Matches(text, "%s").Count;
                if (!textAt.ContainsKey(text)) { textAt[text] = texts.Count; texts.Add(Quote(text)); }
                effects.Add("[" + string.Join(",", new[] { textAt[text].ToString() }.Concat(values.Take(count))) + "]");
            }
            Func<int, int, string> data = (from, count) => string.Join(",", Enumerable.Range(from, count).Select(i => Number(r, "DATA", i)));
            string stats = kind <= 1 ? data(2, 5) : kind <= 6 ? data(2, 8) : kind <= 9 ? data(2, 2) : kind == 10 ? data(1, 2) : kind == 11 ? data(2, 1)
                : kind == 21 ? Number(r, "DATA", 1) + "," + Number(r, "DATA", 3) : "";
            bool worn = kind <= 9 || (kind >= 11 && kind <= 16);
            string description;
            descriptions.TryGetValue(vnum.ToString(), out description);
            sheets.Add("\"" + vnum + "\":[" + kind + "," + (worn ? Number(r, "DATA", 1) : 0) + "," + Number(r, "FLAG", 21) + "," + (worn || kind == 10 || kind == 17 ? Number(r, "TYPE", 2) : 0) + ",[" + stats + "],[" + string.Join(",", effects) + "],"
                + QuoteLines(description ?? "") + "," + Number(r, "VNUM", 2) + (drops.ContainsKey(vnum) ? ",[" + string.Join(",", drops[vnum]) + "]" : "") + "]");
        }
        File.WriteAllText(output, "{\"textos\":[\n" + string.Join(",\n", texts) + "],\n\"mobs\":[\n" + string.Join(",\n", mobList) + "],\n\"fichas\":{\n" + string.Join(",\n", sheets) + "}}\n", new UTF8Encoding(false));
        return sheets.Count;
    }

    // La descripción de cada objeto: va en la línea que sigue a LINEDESC, con [n] en los cambios de línea.
    static Dictionary<string, string> Descriptions(string text, string language)
    {
        Dictionary<string, string> lines = new Dictionary<string, string>(), found = new Dictionary<string, string>();
        foreach (string line in language.Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            int tab = line.IndexOf('\t');
            if (tab > 0) lines[line.Substring(0, tab).Trim()] = line.Substring(tab + 1);
        }
        string vnum = null;
        bool next = false;
        foreach (string line in text.Split(LineBreaks, StringSplitOptions.RemoveEmptyEntries))
        {
            string[] p = line.Split(new[] { '\t', ' ' }, StringSplitOptions.RemoveEmptyEntries);
            if (p.Length == 0) continue;
            string value;
            if (next && vnum != null && lines.TryGetValue(p[0], out value)) found[vnum] = value.Replace("[n]", "\n").Replace('^', ' ').Trim();
            next = p[0] == "LINEDESC";
            if (p[0] == "VNUM") vnum = p[1];
        }
        return found;
    }

    static string QuoteLines(string s) { return "\"" + string.Join("\\n", s.Split('\n').Select(l => Quote(l.Trim())).Select(l => l.Substring(1, l.Length - 2))) + "\""; }

    // Habilidades de ataque de los personajes: [número, nombre, clase (0 a 4) o dueño según la tarjeta, tipo (0 cerca, 1 lejos, 2 magia,
    // 3 a 5 según la clase), 1 si usa el arma secundaria, elemento, ataque, elemento que suma, recarga en décimas,
    // % de crítico y % de daño crítico].
    static List<string> ReadSkills(string text, Dictionary<string, string> names)
    {
        List<string> list = new List<string>();
        foreach (Dictionary<string, List<string[]>> r in Records(text))
        {
            int owner = Number(r, "TYPE", 3);
            if (owner == FlameDruid + 1) owner = FlameDruid;
            string name = NameOf(r, names);
            if (name == "" || Number(r, "TYPE", 1) != 1 || (owner > 4 && owner < 32) || !r.ContainsKey("BASIC")) continue;
            int attack = 0, element = 0, critical = 0, criticalDamage = 0;
            foreach (string[] b in r["BASIC"])
            {
                if (b.Length < 6) continue;
                int first = int.Parse(b[4]), value = first >> 2; // los 2 bits bajos son marcas
                if ((first & 3) != 0) continue; // depende del nivel de quien la usa
                if (b[2] == "3" && b[3] != "4") attack += value;
                else if (b[2] == "7") element += value;
                else if (b[2] == "5" && b[3] == "0") critical += value;
                else if (b[2] == "5" && b[3] == "1") criticalDamage += value;
            }
            // Sin ataque propio, solo pega si es la básica o una física contra un objetivo; el resto son ayudas.
            if (attack <= 0 && element <= 0 && Number(r, "TYPE", 2) != 0 && (Number(r, "TYPE", 4) == 2 || Number(r, "TARGET", 1) != 0 || Number(r, "TARGET", 5) != 0)) continue;
            list.Add("[" + Number(r, "VNUM", 1) + "," + Quote(name) + "," + string.Join(",", new[] { owner, Number(r, "TYPE", 4), Number(r, "TYPE", 5), Number(r, "TYPE", 6),
                attack, element, Number(r, "DATA", 6), critical, criticalDamage }) + "]");
        }
        return list;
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
