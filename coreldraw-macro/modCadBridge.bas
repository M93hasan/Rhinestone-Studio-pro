Attribute VB_Name = "modCadBridge"
Option Explicit

Private Function EnsureLayer(ByVal pg As Page, ByVal layerName As String) As Layer
    Dim lyr As Layer
    On Error Resume Next
    Set lyr = pg.Layers(layerName)
    On Error GoTo 0
    If lyr Is Nothing Then
        Set lyr = pg.CreateLayer(layerName)
    End If
    lyr.Visible = True
    lyr.Editable = True
    Set EnsureLayer = lyr
End Function

Private Function FmtNum(ByVal v As Double) As String
    FmtNum = Replace$(Format$(v, "0.####"), ",", ".")
End Function

Public Sub RenderStonesToDocument(ByRef stones() As PlacedStone, ByVal stoneCount As Long, ByVal outputTarget As String)
    Dim doc As Document
    Dim pg As Page
    Dim oldUnit As cdrUnit
    Dim oldOpt As Boolean
    Dim oldEvents As Boolean
    Dim stoneLayer As Layer
    Dim holeLayer As Layer
    Dim stoneRange As ShapeRange
    Dim holeRange As ShapeRange
    Dim shp As Shape
    Dim i As Long
    Dim rStone As Double, rHole As Double
    Dim drawStones As Boolean, drawHoles As Boolean
    Dim groupStarted As Boolean

    If stoneCount <= 0 Or ActiveDocument Is Nothing Then Exit Sub
    Set doc = ActiveDocument
    Set pg = doc.ActivePage

    drawStones = (outputTarget = "stones" Or outputTarget = "both")
    drawHoles = (outputTarget = "holes" Or outputTarget = "both")

    oldUnit = doc.Unit
    oldOpt = Application.Optimization
    oldEvents = Application.EventsEnabled
    groupStarted = False

    On Error GoTo Cleanup
    Application.Optimization = True
    Application.EventsEnabled = False
    doc.Unit = cdrMillimeter
    doc.ReferencePoint = cdrCenter
    doc.BeginCommandGroup Tr("Rhinestone Ta{s} Dizimi")
    groupStarted = True

    If drawHoles Then
        Set holeLayer = EnsureLayer(pg, Tr("Rhinestone - Kesim Delikleri"))
        Set holeRange = CreateShapeRange
    End If
    If drawStones Then
        Set stoneLayer = EnsureLayer(pg, Tr("Rhinestone - Ta{s}lar"))
        Set stoneRange = CreateShapeRange
    End If

    For i = 0 To stoneCount - 1
        If drawHoles Then
            rHole = stones(i).HoleDiameter * 0.5
            Set shp = holeLayer.CreateEllipse2(stones(i).x, stones(i).y, rHole, rHole)
            shp.Fill.ApplyNoFill
            shp.Outline.SetProperties 0.1, , CreateRGBColor(15, 118, 110)
            holeRange.Add shp
        End If
        If drawStones Then
            rStone = stones(i).StoneDiameter * 0.5
            Set shp = stoneLayer.CreateEllipse2(stones(i).x, stones(i).y, rStone, rStone)
            shp.Fill.ApplyUniformFill CreateRGBColor(stones(i).ColorR, stones(i).ColorG, stones(i).ColorB)
            shp.Outline.SetProperties 0.08, , CreateRGBColor(60, 56, 48)
            stoneRange.Add shp
        End If
    Next i

    If drawHoles Then
        If holeRange.Count > 1 Then holeRange.Group
    End If
    If drawStones Then
        If stoneRange.Count > 1 Then stoneRange.Group
    End If

Cleanup:
    If groupStarted Then doc.EndCommandGroup
    doc.Unit = oldUnit
    Application.EventsEnabled = oldEvents
    Application.Optimization = oldOpt
    Application.Refresh
    If Err.Number <> 0 Then
        MsgBox Tr("Katman {c}iziminde hata: ") & Err.Description, vbExclamation, "Rhinestone Studio Pro"
    End If
End Sub

Public Function ExportSelectionToWebSvg() As String
    Dim geom As ExtractedGeometry
    Dim minX As Double, maxX As Double, minY As Double, maxY As Double
    Dim wMm As Double, hMm As Double
    Dim filePath As String
    Dim fNum As Integer
    Dim c As Long, h As Long, i As Long
    Dim dStr As String

    ExportSelectionToWebSvg = ""
    If Not ExtractGeometryFromSelection(geom, 0.35) Then
        MsgBox Tr("{O}nce CorelDRAW sayfas{i}nda bir veya daha fazla vekt{o}r {s}ekil se{c}in."), vbExclamation, "Rhinestone Studio Pro"
        Exit Function
    End If

    filePath = Application.CorelScriptTools.GetFileBox(Tr("SVG Dosyas{i} (*.svg)|*.svg"), Tr("Web Uygulamas{i} {I}{c}in SVG Kaydet"), 1, "rhinestone-sekil.svg", ".svg")
    If Len(filePath) = 0 Then Exit Function

    GeometryBounds geom, minX, maxX, minY, maxY
    wMm = MaxDbl(1#, maxX - minX)
    hMm = MaxDbl(1#, maxY - minY)

    fNum = FreeFile
    Open filePath For Output As #fNum
    Print #fNum, "<?xml version=""1.0"" encoding=""UTF-8""?>"
    Print #fNum, "<svg xmlns=""http://www.w3.org/2000/svg"" width=""" & FmtNum(wMm) & "mm"" height=""" & FmtNum(hMm) & "mm"" viewBox=""0 0 " & FmtNum(wMm) & " " & FmtNum(hMm) & """>"

    For c = 0 To geom.ComponentCount - 1
        dStr = RingToSvgPath(geom.Components(c).Outer, minX, maxY, True)
        For h = 0 To geom.Components(c).HoleCount - 1
            dStr = dStr & " " & RingToSvgPath(geom.Components(c).Holes(h), minX, maxY, True)
        Next h
        Print #fNum, "  <path fill=""#ffffff"" fill-rule=""evenodd"" stroke=""#1a1917"" stroke-width=""0.2"" d=""" & dStr & """/>"
    Next c

    For i = 0 To geom.OpenPathCount - 1
        dStr = RingToSvgPath(geom.OpenPaths(i), minX, maxY, False)
        Print #fNum, "  <path fill=""none"" stroke=""#b45309"" stroke-width=""0.25"" d=""" & dStr & """/>"
    Next i

    Print #fNum, "</svg>"
    Close #fNum

    ExportSelectionToWebSvg = filePath
    MsgBox Tr("SVG dosyas{i} mm {o}l{c}{u}s{u}yle kaydedildi:{cr}") & filePath, vbInformation, "Rhinestone Studio Pro"
End Function

Private Function RingToSvgPath(ByRef ring As PolygonRing, ByVal minX As Double, ByVal maxY As Double, ByVal closeIt As Boolean) As String
    Dim i As Long, parts() As String
    ReDim parts(0 To ring.Count - 1)
    For i = 0 To ring.Count - 1
        If i = 0 Then
            parts(i) = "M" & FmtNum(ring.Pts(i).x - minX) & " " & FmtNum(maxY - ring.Pts(i).y)
        Else
            parts(i) = "L" & FmtNum(ring.Pts(i).x - minX) & " " & FmtNum(maxY - ring.Pts(i).y)
        End If
    Next i
    RingToSvgPath = Join(parts, " ") & IIf(closeIt, " Z", "")
End Function

Public Function ImportCutFileIntoCorel() As Boolean
    Dim doc As Document
    Dim oldUnit As cdrUnit
    Dim filePath As String
    Dim lyr As Layer
    Dim impFilter As cdrFilter
    Dim groupStarted As Boolean

    ImportCutFileIntoCorel = False
    If ActiveDocument Is Nothing Then
        MsgBox Tr("{O}nce a{c}{i}k bir CorelDRAW belgesi olu{s}turun veya a{c}{i}n."), vbExclamation, "Rhinestone Studio Pro"
        Exit Function
    End If

    filePath = Application.CorelScriptTools.GetFileBox(Tr("Kesim Dosyas{i} (*.svg;*.dxf)|*.svg;*.dxf"), Tr("Rhinestone Studio Pro Kesim Dosyas{i}n{i} {I}{c}e Aktar"), 0)
    If Len(filePath) = 0 Then Exit Function

    Set doc = ActiveDocument
    oldUnit = doc.Unit
    groupStarted = False
    On Error GoTo Cleanup
    doc.Unit = cdrMillimeter
    doc.BeginCommandGroup Tr("Rhinestone Kesim Dosyas{i} {I}{c}e Aktar")
    groupStarted = True

    Set lyr = EnsureLayer(doc.ActivePage, Tr("Rhinestone - Web Kesim"))
    lyr.Activate

    If LCase$(Right$(filePath, 4)) = ".dxf" Then
        impFilter = cdrDXF
    Else
        impFilter = cdrSVG
    End If

    lyr.Import filePath, impFilter
    ImportCutFileIntoCorel = True

Cleanup:
    If groupStarted Then doc.EndCommandGroup
    doc.Unit = oldUnit
    Application.Refresh
    If Err.Number <> 0 Then
        MsgBox Tr("Kesim dosyas{i} i{c}e aktar{i}lamad{i}: ") & Err.Description, vbExclamation, "Rhinestone Studio Pro"
    End If
End Function
