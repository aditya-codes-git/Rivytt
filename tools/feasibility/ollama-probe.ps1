param(
    [Parameter(Mandatory)] [string] $ModelsPath,
    [int] $Port = 11435,
    [switch] $Benchmark,
    [switch] $CpuOnly,
    [ValidateRange(1,2)] [int] $Samples = 2,
    [ValidateRange(16,256)] [int] $OutputTokens = 128,
    [ValidateRange(5,120)] [int] $InferenceTimeout = 45
)

$ErrorActionPreference = 'Stop'
$models = (Resolve-Path -LiteralPath $ModelsPath).Path
$artifacts = Join-Path $PSScriptRoot '../../.m0'
New-Item -ItemType Directory -Force -Path $artifacts | Out-Null
$run = Join-Path $artifacts ('ollama-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run | Out-Null
$uri = "http://127.0.0.1:$Port"
$settings = @{
    OLLAMA_HOST = "127.0.0.1:$Port"
    OLLAMA_MODELS = $models
    OLLAMA_NOPRUNE = '1'
    OLLAMA_NO_CLOUD = '1'
    OLLAMA_NUM_PARALLEL = '1'
    OLLAMA_MAX_LOADED_MODELS = '1'
}

function Invoke-LocalOllama($Route, $Body, $Timeout = 10) {
    Invoke-RestMethod "$uri/api/$Route" -NoProxy -Method Post -TimeoutSec $Timeout `
        -Body ($Body | ConvertTo-Json -Depth 8 -Compress) -ContentType 'application/json'
}

$available = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($available) { throw "Ollama probe port $Port is already in use." }

$probe = Start-Process -FilePath (Get-Command ollama.exe).Source -ArgumentList 'serve' `
    -Environment $settings -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $run 'stdout.log') -RedirectStandardError (Join-Path $run 'stderr.log')
try {
    $server = $null
    for ($attempt = 0; $attempt -lt 12 -and -not $probe.HasExited; $attempt++) {
        try { $server = Invoke-RestMethod "$uri/api/version" -NoProxy -TimeoutSec 2; break }
        catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $server -or $probe.HasExited) { throw "Ollama probe did not start. See $run" }

    $metadata = @((Invoke-RestMethod "$uri/api/tags" -NoProxy -TimeoutSec 5).models | ForEach-Object {
        $tag = $_
        $info = Invoke-LocalOllama 'show' @{ model = $tag.name }
        [pscustomobject]@{
            model = $tag.name
            digest = $tag.digest
            sizeBytes = $tag.size
            quantization = $info.details.quantization_level
            capabilities = @($info.capabilities)
            contextMetadata = @($info.model_info.PSObject.Properties | Where-Object Name -Like '*.context_length' |
                ForEach-Object { "$($_.Name)=$($_.Value)" })
        }
    })
    $report = [ordered]@{ server = $server.version; modelsPath = $models; models = $metadata;
        backend = $(if ($CpuOnly) { 'cpu-only' } else { 'automatic' }); benchmark = @() }
    $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $run 'summary.json')
    if ($Benchmark) {
        $cases = @(
            @{ model = 'qwen3:4b'; key = 'cause'; expected = 'port in use'; prompt = 'Log: test server refused to start with EADDRINUSE on TCP port 8080. Return one JSON object with key cause and exact value port in use.' },
            @{ model = 'qwen2.5-coder:7b'; key = 'output'; expected = '10'; prompt = 'In JavaScript, what does [2,3,5].reduce((sum, n) => sum + n, 0) return? Return one JSON object with key output containing the answer as a string.' }
        )
        foreach ($case in $cases) {
            if ($case.model -notin $metadata.model) { continue }
            foreach ($sample in @('first', 'second')[0..($Samples - 1)]) {
                $options = @{ num_ctx = 2048; num_predict = $OutputTokens; temperature = 0 }
                if ($CpuOnly) { $options.num_gpu = 0 }
                try {
                    $reply = Invoke-LocalOllama 'generate' @{
                        model = $case.model; prompt = $case.prompt; think = $false; stream = $false
                        keep_alive = $(if ($sample -eq 'first' -and $Samples -gt 1) { '2m' } else { 0 })
                        format = @{ type = 'object'; properties = @{ ($case.key) = @{ type = 'string'; maxLength = 32 } };
                            required = @($case.key); additionalProperties = $false }
                        options = $options
                    } $InferenceTimeout
                    $parsed = $null
                    $parseError = $null
                    try { $parsed = $reply.response | ConvertFrom-Json -AsHashtable }
                    catch { $parseError = 'Invalid JSON in model response' }
                    $report.benchmark += [pscustomobject]@{
                        model = $case.model; sample = $sample; contextRequested = 2048; outputCap = $OutputTokens
                        passed = ($reply.done -and $parsed.Count -eq 1 -and $parsed[$case.key] -ceq $case.expected)
                        totalMs = [math]::Round($reply.total_duration / 1e6)
                        loadMs = [math]::Round($reply.load_duration / 1e6)
                        outputTokens = $reply.eval_count
                        doneReason = $reply.done_reason
                        parseError = $parseError
                    }
                } catch {
                    $report.benchmark += [pscustomobject]@{ model = $case.model; sample = $sample; passed = $false; error = $_.Exception.Message }
                    break
                }
            }
        }
    }
    $report | ConvertTo-Json -Depth 8 | Tee-Object -FilePath (Join-Path $run 'summary.json')
} finally {
    if (-not $probe.HasExited) {
        & taskkill.exe /PID $probe.Id /T /F | Out-Null
        $probe.Refresh()
        if (-not $probe.HasExited) { Stop-Process -InputObject $probe }
    }
}
