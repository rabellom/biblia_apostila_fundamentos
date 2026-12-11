param(
    [string]$ToolRoot = (Join-Path $PSScriptRoot '../biblia-fontes/android-build'),
    [string]$Output,
    [switch]$PublicRelease
)

$ErrorActionPreference = 'Stop'
$ToolRoot = (Resolve-Path -LiteralPath $ToolRoot).Path
$project = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$android = Join-Path $project 'android'
$jdk = Get-ChildItem -Directory -LiteralPath (Join-Path $ToolRoot 'jdk') | Select-Object -First 1
$tools = Get-ChildItem -Directory -LiteralPath (Join-Path $ToolRoot 'build-tools-35') | Select-Object -First 1
$platform = Get-ChildItem -Directory -LiteralPath (Join-Path $ToolRoot 'platform-35') | Select-Object -First 1
$androidJar = Join-Path $platform.FullName 'android.jar'
if (!$Output) {
    $Output = if ($PublicRelease) { Join-Path $ToolRoot 'Verbo-GitHub.apk' } else { Join-Path $project 'Verbo.apk' }
}
$outputFile = [System.IO.Path]::GetFullPath($Output)

function Invoke-BuildTool([string]$Executable, [string[]]$ToolArguments) {
    & $Executable @ToolArguments
    if ($LASTEXITCODE -ne 0) { throw "Falha ao executar $(Split-Path -Leaf $Executable)." }
}

$staging = Join-Path $ToolRoot ('verbo-' + [Guid]::NewGuid().ToString('N'))
$classes = Join-Path $staging 'classes'
$dex = Join-Path $staging 'dex'
$assets = Join-Path $staging 'assets'
New-Item -ItemType Directory -Path $staging,$classes,$dex,$assets | Out-Null
Copy-Item -Path (Join-Path $project 'dist/*') -Destination $assets -Recurse
$manifestPath = Join-Path $android 'AndroidManifest.xml'
$local = Join-Path $project '../biblia-fontes/local-editions'
if ($PublicRelease) {
    [xml]$manifest = Get-Content -Raw -LiteralPath $manifestPath
    $manifest.DocumentElement.SetAttribute('package', 'com.verbo.biblia.aberto')
    $manifest.manifest.application.SetAttribute('label', 'http://schemas.android.com/apk/res/android', 'Verbo (GitHub)')
    $manifestPath = Join-Path $staging 'AndroidManifest.xml'
    $manifest.Save($manifestPath)
} elseif (Test-Path -LiteralPath $local) {
    foreach ($entry in 'ara','arc','naa','alignment','index','search') {
        $source = Join-Path $local $entry
        if (Test-Path -LiteralPath $source) { Copy-Item -LiteralPath $source -Destination (Join-Path $assets 'data') -Recurse -Force }
    }
    $startPage = Join-Path $assets 'index.html'
    $html = [System.IO.File]::ReadAllText($startPage)
    [System.IO.File]::WriteAllText($startPage, $html.Replace('<html lang="pt-BR">', '<html lang="pt-BR" data-local-editions="true">'))
}

$oldJavaHome = $env:JAVA_HOME
$env:JAVA_HOME = $jdk.FullName
try {
    $aapt = Join-Path $tools.FullName 'aapt2.exe'
    $javac = Join-Path $jdk.FullName 'bin/javac.exe'
    $zipalign = Join-Path $tools.FullName 'zipalign.exe'
    $signer = Join-Path $tools.FullName 'apksigner.bat'
    $resources = Join-Path $staging 'resources.zip'
    $code = Join-Path $staging 'classes.jar'
    $unsigned = Join-Path $staging 'unsigned.apk'
    $aligned = Join-Path $staging 'aligned.apk'
    $signed = Join-Path $staging 'Verbo.apk'

    Invoke-BuildTool $aapt @('compile','--dir',(Join-Path $android 'res'),'-o',$resources)
    Invoke-BuildTool $aapt @('link','-o',$unsigned,'-I',$androidJar,'--manifest',$manifestPath,$resources)
    Invoke-BuildTool $javac @('--release','8','-encoding','UTF-8','-classpath',$androidJar,'-d',$classes,(Join-Path $android 'src/com/verbo/biblia/MainActivity.java'))
    [System.IO.Compression.ZipFile]::CreateFromDirectory($classes, $code)
    Invoke-BuildTool (Join-Path $tools.FullName 'd8.bat') @('--min-api','28','--lib',$androidJar,'--output',$dex,$code)
    $archive = [System.IO.Compression.ZipFile]::Open($unsigned, [System.IO.Compression.ZipArchiveMode]::Update)
    try {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $dex 'classes.dex'), 'classes.dex') | Out-Null
        foreach ($file in Get-ChildItem -LiteralPath $assets -File -Recurse) {
            $assetPath = [System.IO.Path]::GetRelativePath($assets, $file.FullName).Replace('\', '/')
            if ($PublicRelease -and $assetPath -match '^data/(?:(?:ara|arc|naa|alignment)/|(?:index|search)/(?:ara|arc|naa)\.json$)') {
                throw "O APK de distribuição encontrou um arquivo reservado ao uso local."
            }
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, "assets/$assetPath") | Out-Null
        }
    } finally {
        $archive.Dispose()
    }
    Invoke-BuildTool $zipalign @('-f','4',$unsigned,$aligned)

    $keyName = if ($PublicRelease) { 'verbo-github' } else { 'verbo-install' }
    $keystore = Join-Path $ToolRoot "$keyName.p12"
    $passFile = Join-Path $ToolRoot "$keyName.pass"
    if (-not (Test-Path -LiteralPath $passFile)) {
        if (Test-Path -LiteralPath $keystore) { throw 'A senha da chave existente não foi encontrada.' }
        [System.IO.File]::WriteAllText($passFile, [Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(24)))
    }
    $env:VERBO_APK_SIGN_PASS = [System.IO.File]::ReadAllText($passFile).Trim()
    if (-not (Test-Path -LiteralPath $keystore)) {
        $keytool = Join-Path $jdk.FullName 'bin/keytool.exe'
        $certificateName = if ($PublicRelease) { 'CN=Verbo GitHub' } else { 'CN=Verbo Local' }
        Invoke-BuildTool $keytool @('-genkeypair','-keystore',$keystore,'-storetype','PKCS12','-storepass:env','VERBO_APK_SIGN_PASS','-alias','verbo','-keyalg','RSA','-keysize','3072','-validity','10000','-dname',$certificateName)
    }
    Invoke-BuildTool $signer @('sign','--ks',$keystore,'--ks-key-alias','verbo','--ks-pass','env:VERBO_APK_SIGN_PASS','--out',$signed,$aligned)
    Invoke-BuildTool $signer @('verify','--verbose',$signed)
    Invoke-BuildTool $zipalign @('-c','4',$signed)
    Copy-Item -LiteralPath $signed -Destination $outputFile -Force
    Get-Item -LiteralPath $outputFile | Select-Object FullName,Length
} finally {
    Remove-Item Env:VERBO_APK_SIGN_PASS -ErrorAction SilentlyContinue
    $env:JAVA_HOME = $oldJavaHome
}
