# Gói rscode/ thành .tools/claude-office.vsix (vsix là một file zip với hai tờ khai).
import json, pathlib, zipfile
root = pathlib.Path(__file__).parent.parent
p = json.loads((root / "rscode/package.json").read_text("utf8"))
manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
<Metadata><Identity Language="en-US" Id="{p["name"]}" Version="{p["version"]}" Publisher="{p["publisher"]}"/><DisplayName>{p["displayName"]}</DisplayName><Description xml:space="preserve">{p["description"]}</Description>
<Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="{p["engines"]["vscode"]}"/><Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui"/></Properties></Metadata>
<Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation><Dependencies/>
<Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/></Assets></PackageManifest>'''
types = '<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json"/><Default Extension=".js" ContentType="application/javascript"/><Default Extension=".vsixmanifest" ContentType="text/xml"/></Types>'
out = root / ".tools/claude-office.vsix"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("extension.vsixmanifest", manifest)
    z.writestr("[Content_Types].xml", types)
    for n in ("package.json", "main.js"):
        z.write(root / "rscode" / n, f"extension/{n}")
print(out)
