param(
  [string]$WordListFolder = "D:\.codex\mao\wordlist",
  [string]$OutputFile = "D:\.codex\mao_game\words.js"
)

$ErrorActionPreference = "Stop"

function Get-ChineseName([string]$BaseName) {
  $BaseName = $BaseName -replace "\.ocr$", ""
  $yiLin = -join ([char]0x8BD1, [char]0x6797)
  $elective = -join ([char]0x9009, [char]0x62E9, [char]0x6027, [char]0x5FC5, [char]0x4FEE)
  $required = -join ([char]0x5FC5, [char]0x4FEE)
  if ($BaseName -match "^(?i:Yi(?:l)?Lin)_XB(?<book>\d+)U(?<unit>\d+)$") {
    return "$yiLin $elective$($Matches.book) Unit $($Matches.unit)"
  }
  if ($BaseName -match "^(?i:Yi(?:l)?Lin)_B(?<book>\d+)U(?<unit>\d+)$") {
    return "$yiLin $required$($Matches.book) Unit $($Matches.unit)"
  }
  return $BaseName
}

function Normalize-Pos([string]$Pos) {
  $value = $Pos.ToLowerInvariant().Trim(".")
  switch -Regex ($value) {
    "^n" { return "noun" }
    "^v|^vt|^vi" { return "verb" }
    "^adj|^ad$" { return "adjective" }
    "^adv" { return "adverb" }
    "^prep" { return "preposition" }
    "^conj" { return "conjunction" }
    "^pron" { return "pronoun" }
    "^det" { return "determiner" }
    "^num" { return "number" }
    default { return $value }
  }
}

function Clean-Meaning([string]$Text) {
  $value = $Text -replace "\[[^\]]*\]", ""
  $value = $value -replace "\([0-9]+\)\s*$", ""
  $value = $value -replace "(?i)\b(?:SYN|OPP)\b\s+[A-Za-z ,/'-]+", ""
  $value = $value -replace "(?i)\b(?:sb|sth|somebody|something)\b", ""
  $value = $value -replace "(?i)\b(?:usually|often|especially)\s+(?:sing\.?|pl\.?|passive)\b", ""
  $value = $value -replace "(?i)\b(?:sing\.?|pl\.?|U|C|I|T|BrE|NAmE|formal|informal|literary)\b", ""
  $value = $value -replace "(?i)(?:^|\s)(?:\+?\s*adv\.?\s*/\s*prep\.?|linking verb|usually before noun|not usually before noun|only before noun)(?:\s|$)", " "
  $value = $value -replace "~.*$", ""
  $value = $value -replace "\s+", " "
  return $value.Trim(" ", [char]0x3000, [char]0xFF1B, ";", [char]0xFF5C, "|")
}

function Add-Entry($Map, [string]$Word, [string]$Pos, [string]$Meaning) {
  $cleanWord = ($Word -replace "^\*", "" -replace "\s+", " ").Trim([char[]]@(" ", [char]0x3000, "(", ")"))
  $cleanMeaning = Clean-Meaning $Meaning
  if ($cleanWord.Length -lt 2 -or $cleanMeaning -notmatch "[\u4e00-\u9fff]") { return }
  if ($cleanWord -match "(?i)(SYN|OPP|sth|sb|yourself|somebody|something)") { return }
  if ($cleanWord -match "^(?i:Unit|No Entry|linking|not before|usually before|not usually before|only before|before noun|after noun)$") { return }
  if ($cleanWord -match "^(?i:U|C|I|T|sing|pl|BrE|NAmE)$") { return }

  $key = $cleanWord.ToLowerInvariant()
  if (-not $Map.Contains($key)) {
    $Map[$key] = [ordered]@{ word = $cleanWord; meanings = [System.Collections.ArrayList]@() }
  }
  $normalizedPos = Normalize-Pos $Pos
  $duplicate = $Map[$key].meanings | Where-Object { $_.pos -eq $normalizedPos -and $_.meaning -eq $cleanMeaning }
  if (-not $duplicate) {
    [void]$Map[$key].meanings.Add([ordered]@{ pos = $normalizedPos; meaning = $cleanMeaning })
  }
}

function Parse-DocumentText([string]$Text) {
  $entries = [ordered]@{}
  $lines = $Text -split "[\r\n]+"
  $posPattern = "noun|verb|adj\.?|ad\.?|adv\.?|vt\.?(?:\s*&\s*vi\.?)?|vi\.?|n\.?(?:\s*&\s*vt\.?)?|prep\.?|conj\.?|pron\.?|det\.?|num\.?|exclamation"
  $headword = "\*?[A-Za-z][A-Za-z' -]*?[A-Za-z]"
  $phonetic = "(?:\s*(?:\([^)]{1,15}\))?\s*/[^/\r\n]{1,45}/)?"
  $entryStart = "(?<![A-Za-z])(?<word>$headword)$phonetic\s*(?<![A-Za-z])(?<pos>$posPattern)(?![A-Za-z])"
  $nextEntry = "(?<![A-Za-z])$headword$phonetic\s*(?<![A-Za-z])(?:$posPattern)(?![A-Za-z])"
  $entryPattern = "(?i)$entryStart\s*(?<meaning>.*?)(?=$nextEntry|$)"

  foreach ($rawLine in $lines) {
    $line = ($rawLine -replace "[\r\a]", "" -replace "^[\s\u3000]*\([0-9]+\)", "").Trim()
    if (-not $line) { continue }
    foreach ($match in [regex]::Matches($line, $entryPattern)) {
      Add-Entry $entries $match.Groups["word"].Value $match.Groups["pos"].Value $match.Groups["meaning"].Value
    }
  }
  return @($entries.Values)
}

function Convert-StructuredItems($Items) {
  $entries = [ordered]@{}
  foreach ($item in $Items) {
    if (-not $item.word) { continue }
    if ($item.meanings) {
      foreach ($meaning in $item.meanings) {
        Add-Entry $entries ([string]$item.word) ([string]$meaning.pos) ([string]$meaning.meaning)
      }
    } elseif ($item.pos -and $item.meaning) {
      Add-Entry $entries ([string]$item.word) ([string]$item.pos) ([string]$item.meaning)
    }
  }
  return @($entries.Values)
}

function Get-TextItems([System.IO.FileInfo]$File) {
  switch ($File.Extension.ToLowerInvariant()) {
    ".csv" {
      return Convert-StructuredItems (Import-Csv -LiteralPath $File.FullName)
    }
    ".json" {
      $data = Get-Content -LiteralPath $File.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($data.words) { return Convert-StructuredItems $data.words }
      return Convert-StructuredItems $data
    }
    default {
      return Parse-DocumentText (Get-Content -LiteralPath $File.FullName -Raw -Encoding UTF8)
    }
  }
}

$supportedExtensions = @(".doc", ".docx", ".txt", ".md", ".csv", ".json")
$imageExtensions = @(".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff")
$files = Get-ChildItem -LiteralPath $WordListFolder -File |
  Where-Object {
    $base = $_.BaseName -replace "\.ocr$", ""
    $base -match "^(?i:Yi(?:l)?Lin)_(?:XB|B)\d+U\d+$" -and $supportedExtensions -contains $_.Extension.ToLowerInvariant()
  } |
  Sort-Object Name

if (-not $files) { throw "No matching Word lists found." }

$images = Get-ChildItem -LiteralPath $WordListFolder -File |
  Where-Object {
    $_.BaseName -match "^(?i:Yi(?:l)?Lin)_(?:XB|B)\d+U\d+$" -and $imageExtensions -contains $_.Extension.ToLowerInvariant()
  } |
  Sort-Object Name

$word = $null
$lists = [System.Collections.ArrayList]@()
try {
  foreach ($file in $files) {
    if ($file.Extension -match "^\.(?i:docx?)$") {
      if (-not $word) {
        $word = New-Object -ComObject Word.Application
        $word.Visible = $false
      }
      $doc = $null
      try {
        $doc = $word.Documents.Open($file.FullName, $false, $true)
        $items = Parse-DocumentText $doc.Content.Text
      } finally {
        if ($doc) { $doc.Close($false) }
      }
    } else {
      $items = Get-TextItems $file
    }
    $id = $file.BaseName -replace "\.ocr$", ""
    [void]$lists.Add([ordered]@{
      id = $id
      name = Get-ChineseName $id
      source = $file.Name
      words = $items
    })
    Write-Host "$($file.Name): $($items.Count) entries"
  }
} finally {
  if ($word) { $word.Quit() }
}

$forbiddenPattern = "(?i)(OPP|SYN|sth|\bsb\b|yourself|somebody|something|not before|usually before|only before|linking verb|\[U\]|\[C\]|usually sing|usually pl)"
$invalidEntries = [System.Collections.ArrayList]@()
foreach ($list in $lists) {
  foreach ($item in $list.words) {
    $combined = $item.word + " " + (($item.meanings | ForEach-Object { $_.pos + " " + $_.meaning }) -join " ")
    if ($combined -match $forbiddenPattern) {
      [void]$invalidEntries.Add($list.name + ": " + $item.word)
    }
  }
}
if ($invalidEntries.Count -gt 0) {
  throw "Blocked suspicious entries before writing words.js: $($invalidEntries -join ', ')"
}

$pendingFile = Join-Path $PSScriptRoot "ocr_pending.txt"
if ($images.Count -gt 0) {
  $pending = @(
    "# Images awaiting OCR. Ask Codex to read these images and create matching .ocr.txt files."
    $images.FullName
  )
  [System.IO.File]::WriteAllLines($pendingFile, $pending, [System.Text.UTF8Encoding]::new($false))
  Write-Warning "$($images.Count) image(s) require OCR. See: $pendingFile"
} elseif (Test-Path -LiteralPath $pendingFile) {
  Remove-Item -LiteralPath $pendingFile
}

$json = $lists | ConvertTo-Json -Depth 8 -Compress
$content = "/* Generated by sync_wordlists.ps1. Do not edit manually. */`r`nconst WORD_LISTS = $json;`r`n"
[System.IO.File]::WriteAllText($OutputFile, $content, [System.Text.UTF8Encoding]::new($false))
Write-Host "Updated: $OutputFile"
