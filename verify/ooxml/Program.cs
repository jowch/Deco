// Microsoft's own Open XML validator: the nearest thing to asking PowerPoint whether it would offer to repair the file.
using DocumentFormat.OpenXml; using DocumentFormat.OpenXml.Packaging; using DocumentFormat.OpenXml.Validation;
foreach (var path in args) {
  using var doc = PresentationDocument.Open(path, false);
  foreach (var e in new OpenXmlValidator(FileFormatVersions.Microsoft365).Validate(doc)) Console.WriteLine($"{e.Part?.Uri} {e.Path?.XPath}: {e.Description}");
}
