' Sobe o servidor do Planner (porta 8878, com IA e voz) sem abrir janela.
' Usado pelo inicio automatico do Windows. Se ja estiver de pe, nao faz nada.
Set fso = CreateObject("Scripting.FileSystemObject")
raiz = fso.GetParentFolderName(fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName)))
Set http = CreateObject("MSXML2.XMLHTTP")
On Error Resume Next
http.Open "GET", "http://127.0.0.1:8878/api/ia/status", False
http.Send
If Err.Number = 0 And http.Status = 200 Then WScript.Quit
On Error GoTo 0
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = raiz
sh.Environment("Process")("PORT") = "8878"
sh.Run "cmd /c node scripts\build.cjs && node backend\servidor.cjs", 0, False
