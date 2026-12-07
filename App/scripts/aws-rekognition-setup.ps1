# Crea en TU cuenta de AWS lo que Pasele necesita para reconocer rostros:
#   1. la colección de Rekognition `pasele-faces`
#   2. un usuario de IAM `pasele-rekognition` que solo puede usar esa colección
#   3. su llave de acceso, guardada en App/.secrets/rekognition.txt (git la ignora; no se imprime)
#
# Uso, con una sesión de administrador:
#   aws login --profile pasele-admin
#   .\scripts\aws-rekognition-setup.ps1 -Profile pasele-admin
param(
  [Parameter(Mandatory)] [string] $Profile,
  [string] $Region = "us-east-1",
  [string] $Collection = "pasele-faces",
  [string] $UserName = "pasele-rekognition"
)
$ErrorActionPreference = "Stop"
$aws = @("--profile", $Profile)

$account = aws sts get-caller-identity @aws --query Account --output text
if (-not $account) { throw "No hay sesión de AWS con el perfil '$Profile'." }

# 1. Colección (si ya existe, se deja como está).
aws rekognition create-collection --collection-id $Collection --region $Region @aws 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host "La colección ya existía o no se pudo crear; se continúa." }

# 2. Usuario con permisos mínimos sobre esa colección.
$policy = @{
  Version   = "2012-10-17"
  Statement = @(@{
    Effect   = "Allow"
    Action   = @("rekognition:IndexFaces", "rekognition:SearchFacesByImage", "rekognition:DeleteFaces")
    Resource = "arn:aws:rekognition:${Region}:${account}:collection/${Collection}"
  })
} | ConvertTo-Json -Depth 5 -Compress
$policyFile = New-TemporaryFile
Set-Content -Path $policyFile -Value $policy -Encoding ascii

aws iam create-user --user-name $UserName @aws 2>$null | Out-Null
aws iam put-user-policy --user-name $UserName --policy-name pasele-rekognition --policy-document "file://$policyFile" @aws
Remove-Item $policyFile

# 3. Llave de acceso, solo a un archivo local. Si ya hay 2 llaves, AWS lo rechaza y hay que borrar una.
$key = aws iam create-access-key --user-name $UserName @aws --query AccessKey --output json | ConvertFrom-Json
$dir = Join-Path $PSScriptRoot "..\.secrets"
New-Item -ItemType Directory -Force $dir | Out-Null
@(
  "REKOGNITION_ACCESS_KEY_ID=$($key.AccessKeyId)",
  "REKOGNITION_SECRET_ACCESS_KEY=$($key.SecretAccessKey)",
  "REKOGNITION_REGION=$Region",
  "REKOGNITION_COLLECTION_ID=$Collection"
) | Set-Content -Path (Join-Path $dir "rekognition.txt") -Encoding ascii

Write-Host "Listo. Colección '$Collection' y usuario '$UserName' creados en la cuenta $account."
Write-Host "Las credenciales quedaron en App/.secrets/rekognition.txt. Avísale a Claude para subirlas a Vercel."
