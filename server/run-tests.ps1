param()
$result = & powershell -noprofile -command "cd C:\Users\Rj\careerboost-ai\server; npm test 2>&1"
Write-Output $result