$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
Write-Host "=== Vie Launcher Worktrees ===" -ForegroundColor Cyan
git -C $repoRoot worktree list

$paths = @(
    $repoRoot,
    'd:\Vie-Worktrees\vie-launcher-macos',
    'd:\Vie-Worktrees\vie-launcher-linux',
    'd:\Vie-Worktrees\vie-launcher-android'
)

foreach ($p in $paths) {
    if (Test-Path $p) {
        $branch = git -C $p rev-parse --abbrev-ref HEAD
        $status = git -C $p status -s
        $count = if ($status) { ($status | Measure-Object).Count } else { 0 }
        Write-Host ("[{0}] {1} -> {2} changed file(s)" -f $branch, $p, $count)
    } else {
        Write-Host ("[MISSING] {0}" -f $p) -ForegroundColor Yellow
    }
}
