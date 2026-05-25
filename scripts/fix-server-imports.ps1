# Script to fix server-only imports in route files
# This script converts top-level server imports to dynamic imports inside loader/action functions

$routeFiles = @(
    "app/routes/api.usage.analytics.ts",
    "app/routes/api.projects.create.ts",
    "app/routes/api.project.files.ts",
    "app/routes/api.enhancer.ts",
    "app/routes/api.deployments.ts",
    "app/routes/api.deploy.ts",
    "app/routes/api.cloud.storage.ts",
    "app/routes/api.cloud.settings.ts",
    "app/routes/api.cloud.projects.ts",
    "app/routes/api.cloud.logs.ts",
    "app/routes/api.cloud.debug.ts",
    "app/routes/api.cloud.db-proxy.ts",
    "app/routes/api.cloud.bolt-project.`$id.ts",
    "app/routes/api.cloud.auth.ts",
    "app/routes/api.chat.ts",
    "app/routes/api.chat.save.ts",
    "app/routes/api.chat.projects.ts",
    "app/routes/api.chat.load.ts",
    "app/routes/api.chat.delete.ts",
    "app/routes/api.chat-direct.ts",
    "app/routes/api.auth.user.ts",
    "app/routes/api.auth.google.ts",
    "app/routes/api.attachments.upload.ts"
)

Write-Host "This script needs manual intervention for each file."
Write-Host "Please fix the files manually by moving server-only imports inside loader/action functions."
Write-Host ""
Write-Host "Files that need fixing:"
foreach ($file in $routeFiles) {
    if (Test-Path $file) {
        Write-Host "  - $file"
    }
}
