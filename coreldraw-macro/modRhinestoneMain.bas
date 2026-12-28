Attribute VB_Name = "modRhinestoneMain"
Option Explicit

Public Sub RhinestoneStudioAc()
    frmRhinestoneStudio.Show vbModeless
End Sub

Public Sub HizliDogalKarisikSik()
    RunQuickPreset "natural-mixed", True
End Sub

Public Sub HizliCizgiTakibi()
    RunQuickPreset "line", False
End Sub

Public Sub HizliCiftCizgiTakibi()
    RunQuickPreset "double-line", False
End Sub

Public Sub HizliIzgara()
    RunQuickPreset "grid", False
End Sub

Public Sub HizliBalPetegi()
    RunQuickPreset "honeycomb", False
End Sub

Public Sub SecimiSvgDisaAktar()
    ExportSelectionToWebSvg
End Sub

Public Sub KesimDosyasiIceAktar()
    ImportCutFileIntoCorel
End Sub

Private Sub RunQuickPreset(ByVal layoutMode As String, ByVal multiSize As Boolean)
    Dim catalog() As StoneSizeSpec
    Dim selSpecs() As StoneSizeSpec, origIndices() As Long
    Dim geom As ExtractedGeometry
    Dim st As LayoutSettings
    Dim stones() As PlacedStone, report As LayoutReport
    Dim msg As String, i As Long

    If Not ExtractGeometryFromSelection(geom, 0.35) Then
        MsgBox Tr("{O}nce CorelDRAW sayfas{i}nda bir veya daha fazla vekt{o}r {s}ekil se{c}in."), vbExclamation, "Rhinestone Studio Pro"
        Exit Sub
    End If

    GetDefaultCatalog catalog
    st = DefaultLayoutSettings()
    st.LayoutMode = layoutMode

    If multiSize Then
        ReDim selSpecs(0 To 2): ReDim origIndices(0 To 2)
        selSpecs(0) = catalog(0): origIndices(0) = 0 ' SS6
        selSpecs(1) = catalog(2): origIndices(1) = 2 ' SS10
        selSpecs(2) = catalog(4): origIndices(2) = 4 ' SS16
    Else
        ReDim selSpecs(0 To 0): ReDim origIndices(0 To 0)
        selSpecs(0) = catalog(2): origIndices(0) = 2 ' SS10
        st.SingleSizeIndex = 2
    End If

    CalculateLayout geom, selSpecs, origIndices, st, stones, report
    If report.TotalStones > 0 Then
        RenderStonesToDocument stones, report.TotalStones, st.OutputTarget
    End If

    msg = Tr("Toplam ta{s}: ") & CStr(report.TotalStones) & vbCrLf
    For i = LBound(selSpecs) To UBound(selSpecs)
        msg = msg & selSpecs(i).SsCode & ": " & CStr(report.CountsBySize(origIndices(i))) & "   "
    Next i
    msg = msg & vbCrLf & Tr("Ta{s}/Delik ihlali: ") & CStr(report.StoneViolations) & " / " & CStr(report.HoleViolations)
    If Len(report.WarningText) > 0 Then msg = msg & vbCrLf & report.WarningText
    MsgBox msg, vbInformation, "Rhinestone Studio Pro"
End Sub
