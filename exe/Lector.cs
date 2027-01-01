// Lee el texto de una captura con el reconocimiento de texto que trae Windows 10 y 11. La imagen no sale del ordenador ni se guarda.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using Windows.Foundation;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

static class Reader
{
    // Una línea por renglón, de arriba abajo. Las ventanas que están una al lado de la otra van por separado, con una línea en blanco entre ellas.
    public static string Read(byte[] image)
    {
        OcrEngine engine = OcrEngine.TryCreateFromLanguage(new Language("es-ES")) ?? OcrEngine.TryCreateFromUserProfileLanguages();
        if (engine == null) throw new Exception("Windows no tiene el reconocimiento de texto en español. Añade el idioma español en la configuración de Windows.");
        using (InMemoryRandomAccessStream stream = new InMemoryRandomAccessStream())
        using (DataWriter writer = new DataWriter(stream))
        {
            writer.WriteBytes(image);
            Wait(writer.StoreAsync());
            stream.Seek(0);
            BitmapDecoder decoder = Wait(BitmapDecoder.CreateAsync(stream));
            using (SoftwareBitmap bitmap = Wait(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied)))
            {
                OcrResult result = Wait(engine.RecognizeAsync(bitmap));
                return string.Join("\n\n", Columns(result.Lines).Select(c => string.Join("\n", c.OrderBy(l => l.Words.Min(w => w.BoundingRect.Y)).Select(l => l.Text))));
            }
        }
    }

    // Junta los renglones que comparten sitio a lo ancho, de izquierda a derecha.
    static List<List<OcrLine>> Columns(IEnumerable<OcrLine> lines)
    {
        List<List<OcrLine>> columns = new List<List<OcrLine>>();
        double end = 0;
        foreach (OcrLine line in lines.OrderBy(l => l.Words.Min(w => w.BoundingRect.X)))
        {
            double right = line.Words.Max(w => w.BoundingRect.X + w.BoundingRect.Width);
            if (columns.Count == 0 || line.Words.Min(w => w.BoundingRect.X) >= end) columns.Add(new List<OcrLine>());
            columns[columns.Count - 1].Add(line);
            end = Math.Max(end, right);
        }
        return columns;
    }

    // Sin async: el compilador que trae Windows no tiene las piezas para usarlo con estas operaciones.
    static T Wait<T>(IAsyncOperation<T> operation)
    {
        while (operation.Status == AsyncStatus.Started) Thread.Sleep(5);
        return operation.GetResults(); // si ha fallado, lanza el error
    }
}