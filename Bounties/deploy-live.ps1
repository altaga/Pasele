# Actualiza los stacks vivos de WooCommerce y Shopify.
#   ./Bounties/deploy-live.ps1 -DiffOnly   solo muestra lo que cambiaría
#   ./Bounties/deploy-live.ps1             despliega; CDK pide confirmación si cambian permisos
#   ./Bounties/deploy-live.ps1 -Only shopify   solo un proyecto (wordpress | shopify)
param(
    [ValidateSet("wordpress", "shopify")]
    [string[]]$Only = @("wordpress", "shopify"),
    [switch]$DiffOnly,
    [string]$VenvScripts = "$env:TEMP\claude\s\552844590800\scratchpad\venv\Scripts"
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path "$VenvScripts\python.exe")) {
    throw "No hay Python con aws-cdk-lib en $VenvScripts. Crea un venv, instala wordpress/infra/requirements.txt y pásalo con -VenvScripts."
}
$env:PATH = "$VenvScripts;$env:PATH"
$env:PYTHONUTF8 = "1"
$env:PYTHONDONTWRITEBYTECODE = "1"
$app = "python " + ((Join-Path $PSScriptRoot "deploy-live.py") -replace '\\', '/')
$verb = if ($DiffOnly) { "diff" } else { "deploy" }

foreach ($which in $Only) {
    Write-Host "== $which ($verb)"
    $env:WHICH = $which
    $out = Join-Path $env:TEMP "pasele-cdk-$which"
    $extra = @()
    if ($DiffOnly) { $extra += "--change-set=false" }
    Push-Location (Join-Path $PSScriptRoot "$which\infra")
    try {
        npx --yes aws-cdk@2 $verb --app $app -c "@aws-cdk/core:bootstrapQualifier=bounties" --profile bounties --output $out @extra
        if ($LASTEXITCODE -ne 0) { throw "cdk $verb falló en $which" }
    }
    finally { Pop-Location }
}
