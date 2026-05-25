# Quick Stripe Webhook Test
# PowerShell script for Windows

Write-Host "🔍 Quick Stripe Webhook Test" -ForegroundColor Cyan
Write-Host "============================`n" -ForegroundColor Cyan

# Test 1: Check if dev server is running
Write-Host "📋 Test 1: Dev Server Status" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:5173" -Method GET -TimeoutSec 5 -ErrorAction Stop
    Write-Host "✅ Dev server is running" -ForegroundColor Green
} catch {
    Write-Host "❌ Dev server is NOT running" -ForegroundColor Red
    Write-Host "   Please start it with: npm run dev`n" -ForegroundColor Yellow
    exit 1
}

# Test 2: Check webhook test endpoint
Write-Host "`n📋 Test 2: Webhook Test Endpoint" -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:5173/api/stripe/webhook-test" -Method GET -TimeoutSec 5
    if ($response.status -eq "ok") {
        Write-Host "✅ Webhook endpoint is reachable" -ForegroundColor Green
        Write-Host "   Message: $($response.message)" -ForegroundColor Gray
    } else {
        Write-Host "⚠️  Unexpected response from webhook endpoint" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ Failed to reach webhook endpoint" -ForegroundColor Red
    Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test 3: Check environment variables
Write-Host "`n📋 Test 3: Environment Variables" -ForegroundColor Yellow

$envFile = ".dev.vars"
if (Test-Path $envFile) {
    $content = Get-Content $envFile -Raw
    
    $requiredVars = @(
        "STRIPE_SECRET_KEY",
        "STRIPE_WEBHOOK_SECRET",
        "STRIPE_PRICE_ID_Cruise",
        "STRIPE_PRICE_ID_Accelerate",
        "STRIPE_PRICE_ID_TakeOff"
    )
    
    $allPresent = $true
    foreach ($var in $requiredVars) {
        if ($content -match "$var=(.+)") {
            $value = $matches[1].Trim()
            if ($value) {
                Write-Host "✅ $var is set" -ForegroundColor Green
            } else {
                Write-Host "❌ $var is empty" -ForegroundColor Red
                $allPresent = $false
            }
        } else {
            Write-Host "❌ $var is missing" -ForegroundColor Red
            $allPresent = $false
        }
    }
    
    if (-not $allPresent) {
        Write-Host "`n⚠️  Some environment variables are missing!" -ForegroundColor Yellow
    }
} else {
    Write-Host "❌ .dev.vars file not found" -ForegroundColor Red
}

# Summary
Write-Host "`n📊 Summary" -ForegroundColor Cyan
Write-Host "==========" -ForegroundColor Cyan
Write-Host "✅ Basic tests completed!`n" -ForegroundColor Green

Write-Host "📝 Next Steps:" -ForegroundColor Yellow
Write-Host "1. Make sure your VS Code port 5173 is forwarded (Ports tab)" -ForegroundColor White
Write-Host "2. Set port visibility to 'Public'" -ForegroundColor White
Write-Host "3. Copy the forwarded URL" -ForegroundColor White
Write-Host "4. Configure webhook in Stripe Dashboard with that URL" -ForegroundColor White
Write-Host "5. Make a test payment" -ForegroundColor White
Write-Host "6. Check terminal for webhook logs`n" -ForegroundColor White

Write-Host "📖 For detailed debugging: docs/STRIPE_WEBHOOK_DEBUG.md" -ForegroundColor Cyan
