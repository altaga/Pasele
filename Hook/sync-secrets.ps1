# Copia PEY_API_KEY y PEY_WEBHOOK_SECRET de App/.env a los secretos de los dos bounties.
# No imprime los valores. Uso:  ./Hook/sync-secrets.ps1
$ErrorActionPreference = "Stop"
$vars = @{}
Get-Content (Join-Path $PSScriptRoot "..\App\.env") | ForEach-Object {
    if ($_ -match '^(PEY_API_KEY|PEY_WEBHOOK_SECRET)=(.+)$') { $vars[$Matches[1]] = $Matches[2].Trim().Trim('"') }
}
if ($vars.Count -ne 2) { throw "Faltan PEY_API_KEY o PEY_WEBHOOK_SECRET en App/.env" }

$tmp = New-TemporaryFile
try {
    foreach ($stack in "codi-gateway-woo", "codi-gateway-shopify") {
        foreach ($pair in @(@("pey-api", "PEY_API_KEY"), @("pey-webhook", "PEY_WEBHOOK_SECRET"))) {
            Set-Content -Path $tmp -Value $vars[$pair[1]] -NoNewline
            aws secretsmanager put-secret-value --profile bounties --region us-east-1 `
                --secret-id "$stack-$($pair[0])" --secret-string "file://$($tmp.FullName)" --query Name --output text
            if ($LASTEXITCODE -ne 0) { throw "Falló $stack-$($pair[0])" }
        }
    }
} finally {
    Remove-Item $tmp -Force
}
