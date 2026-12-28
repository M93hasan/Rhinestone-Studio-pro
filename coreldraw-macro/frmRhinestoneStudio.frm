VERSION 5.00
Begin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} frmRhinestoneStudio 
   Caption         =   "Rhinestone Studio Pro - CorelDRAW X7+"
   ClientHeight    =   7920
   ClientLeft      =   120
   ClientTop       =   465
   ClientWidth     =   10680
   StartUpPosition =   1  'CenterOwner
End
Attribute VB_Name = "frmRhinestoneStudio"
Attribute VB_GlobalNameSpace = False
Attribute VB_Creatable = False
Attribute VB_PredeclaredId = True
Attribute VB_Exposed = False
Option Explicit

Private mCatalog() As StoneSizeSpec
Private mModeIds() As String
Private mModeDescs() As String

' Controls created dynamically at UserForm_Initialize so zero .frx binary is required
' across CorelDRAW X7, X8, 2017-2025+ (32-bit & 64-bit).
Private lstStones As MSForms.ListBox
Private cmbLayoutMode As MSForms.ComboBox
Private lblModeDesc As MSForms.Label

Private txtGapMm As MSForms.TextBox
Private txtEdgeGapMm As MSForms.TextBox
Private optBasisHole As MSForms.OptionButton
Private optBasisStone As MSForms.OptionButton
Private optOutBoth As MSForms.OptionButton
Private optOutHoles As MSForms.OptionButton
Private optOutStones As MSForms.OptionButton

Private lblSingleStone As MSForms.Label
Private cmbSingleStone As MSForms.ComboBox

Private lblDensity As MSForms.Label
Private txtDensity As MSForms.TextBox
Private lblSeed As MSForms.Label
Private txtSeed As MSForms.TextBox
Private WithEvents btnNewSeed As MSForms.CommandButton

Private lblGradDir As MSForms.Label
Private cmbGradDir As MSForms.ComboBox
Private lblStartDensity As MSForms.Label
Private txtStartDensity As MSForms.TextBox
Private lblEndDensity As MSForms.Label
Private txtEndDensity As MSForms.TextBox

Private lblAngle As MSForms.Label
Private txtAngle As MSForms.TextBox
Private lblRowGap As MSForms.Label
Private txtRowGap As MSForms.TextBox

Private lblRingGap As MSForms.Label
Private txtRingGap As MSForms.TextBox
Private lblCenterX As MSForms.Label
Private txtCenterX As MSForms.TextBox
Private lblCenterY As MSForms.Label
Private txtCenterY As MSForms.TextBox
Private lblRadialDir As MSForms.Label
Private cmbRadialDir As MSForms.ComboBox

Private lblLineOffset As MSForms.Label
Private txtLineOffset As MSForms.TextBox
Private lblDoubleSide As MSForms.Label
Private cmbDoubleSide As MSForms.ComboBox

Private lblBorderStone As MSForms.Label
Private cmbBorderStone As MSForms.ComboBox
Private lblFillType As MSForms.Label
Private cmbFillType As MSForms.ComboBox
Private lblFillStone As MSForms.Label
Private cmbFillStone As MSForms.ComboBox

Private WithEvents btnApply As MSForms.CommandButton
Private WithEvents btnExportSvg As MSForms.CommandButton
Private WithEvents btnImportCut As MSForms.CommandButton
Private WithEvents btnClose As MSForms.CommandButton
Private txtReport As MSForms.TextBox

' Event-bound dropdowns and list
Private WithEvents cmbModeEvents As MSForms.ComboBox
Private WithEvents cmbFillTypeEvents As MSForms.ComboBox
Private WithEvents lstStonesEvents As MSForms.ListBox

Private Sub UserForm_Initialize()
    Dim i As Long

    Me.Caption = Tr("Rhinestone Studio Pro - CorelDRAW X7+ Ta{s} Dizim")
    GetDefaultCatalog mCatalog
    InitModeCatalog

    BuildInterfaceControls

    For i = LBound(mCatalog) To UBound(mCatalog)
        lstStones.AddItem mCatalog(i).SsCode & " (" & Format$(mCatalog(i).StoneDiameter, "0.0") & " / " & Format$(mCatalog(i).HoleDiameter, "0.0") & " mm) - " & mCatalog(i).Label
        If mCatalog(i).Id = "ss6" Or mCatalog(i).Id = "ss10" Or mCatalog(i).Id = "ss16" Then
            lstStones.Selected(i) = True
        End If
    Next i

    cmbLayoutMode.ListIndex = 0
    cmbGradDir.ListIndex = 0
    cmbRadialDir.ListIndex = 0
    cmbDoubleSide.ListIndex = 0
    cmbFillType.ListIndex = 0

    RefreshStoneDropdowns
    UpdateVisibleModeControls

    txtReport.Text = Tr("CorelDRAW sayfas{i}nda bir veya daha fazla {s}ekil se{c}in, ta{s} boylar{i}n{i} ve yerle{s}im t{u}r{u}n{u} belirleyip 'Ta{s}lar{i} Hesapla ve {C}izdir' d{u}{g}mesine t{i}klay{i}n.")
End Sub

Private Sub InitModeCatalog()
    ReDim mModeIds(0 To 14)
    ReDim mModeDescs(0 To 14)

    mModeIds(0) = "natural-mixed":    mModeDescs(0) = Tr("B{u}y{u}k ta{s}lar{i} yerle{s}tirir, kalan ceplere k{u}{c}{u}k ta{s}lar{i} s{i}k{i} dener.")
    mModeIds(1) = "natural-sparse":   mModeDescs(1) = Tr("Ta{s} {c}aplar{i}n{i} k{u}{c}{u}ltmeden mesafeyi art{i}rarak ferah da{g}{i}t{i}r.")
    mModeIds(2) = "free-mix":         mModeDescs(2) = Tr("Se{c}ili boylar{i} organik ve kontroll{u} rastgelelikle harmanlar.")
    mModeIds(3) = "density-gradient": mModeDescs(3) = Tr("Se{c}ilen y{o}nde s{i}ktan seyre{g}e yo{g}unluk ge{c}i{s}i uygular.")
    mModeIds(4) = "size-gradient":    mModeDescs(4) = Tr("Se{c}ilen y{o}nde b{u}y{u}k ta{s}lardan k{u}{c}{u}k ta{s}lara ge{c}i{s} yapar.")
    mModeIds(5) = "diagonal-rows":    mModeDescs(5) = Tr("A{c}{i} ve sat{i}r aral{i}{g}{i} ayarlanabilen d{u}zenli {c}apraz s{i}ralar dizer.")
    mModeIds(6) = "border-fill":      mModeDescs(6) = Tr("{O}nce s{i}n{i}rlar{i} {c}er{c}eveler, kalan i{c} alan{i} se{c}ilen dolguyla doldurur.")
    mModeIds(7) = "circular":         mModeDescs(7) = Tr("Merkez etraf{i}nda e{s} merkezli dairesel halkalar olu{s}turur.")
    mModeIds(8) = "spiral":           mModeDescs(8) = Tr("Merkezden d{i}{s}a kesintisiz tek spiral hat boyunca ta{s} dizer.")
    mModeIds(9) = "radial-outward":   mModeDescs(9) = Tr("Merkezden {i}{s}{i}nsal hatlarla yay{i}l{i}r (halka ve spiralden farkl{i}d{i}r).")
    mModeIds(10) = "double-line":     mModeDescs(10) = Tr("A{c}{i}k veya kapal{i} {c}izginin tek/iki yan{i}nda paralel s{i}ra olu{s}turur.")
    mModeIds(11) = "line":            mModeDescs(11) = Tr("A{c}{i}k {c}izgiyi veya {s}ekil konturunu tek ta{s} boyuyla izler.")
    mModeIds(12) = "contour":         mModeDescs(12) = Tr("Kenar pay{i}n{i} koruyarak d{i}{s} hat ve i{c} bo{s}luk {c}evresini dizer.")
    mModeIds(13) = "grid":            mModeDescs(13) = Tr("E{s}it sat{i}r ve s{u}tun aral{i}kl{i} klasik tek boy {i}zgara dizilimi.")
    mModeIds(14) = "honeycomb":       mModeDescs(14) = Tr("Kayd{i}rmal{i} alt{i}gen sat{i}rlarla s{i}k{i} bal pete{g}i dizilimi.")
End Sub

Private Function AddLabel(ByVal cap As String, ByVal l As Single, ByVal t As Single, ByVal w As Single, ByVal h As Single, Optional ByVal isBold As Boolean = False) As MSForms.Label
    Dim lbl As MSForms.Label
    Set lbl = Me.Controls.Add("Forms.Label.1")
    lbl.Left = l: lbl.Top = t: lbl.Width = w: lbl.Height = h
    lbl.Caption = cap
    If isBold Then lbl.Font.Bold = True
    Set AddLabel = lbl
End Function

Private Function AddTextBox(ByVal val As String, ByVal l As Single, ByVal t As Single, ByVal w As Single, ByVal h As Single) As MSForms.TextBox
    Dim tb As MSForms.TextBox
    Set tb = Me.Controls.Add("Forms.TextBox.1")
    tb.Left = l: tb.Top = t: tb.Width = w: tb.Height = h
    tb.Text = val
    Set AddTextBox = tb
End Function

Private Function AddCombo(ByVal l As Single, ByVal t As Single, ByVal w As Single) As MSForms.ComboBox
    Dim cb As MSForms.ComboBox
    Set cb = Me.Controls.Add("Forms.ComboBox.1")
    cb.Left = l: cb.Top = t: cb.Width = w: cb.Height = 20
    cb.Style = fmStyleDropDownList
    Set AddCombo = cb
End Function

Private Sub BuildInterfaceControls()
    Dim lbl As MSForms.Label

    ' Left column: Stone sizes & Layout mode
    AddLabel Tr("1. Ta{s} Boylar{i} (Ta{s} / Delik mm)"), 12, 10, 230, 14, True
    Set lstStones = Me.Controls.Add("Forms.ListBox.1")
    lstStones.Left = 12: lstStones.Top = 26: lstStones.Width = 235: lstStones.Height = 118
    lstStones.MultiSelect = fmMultiSelectMulti
    lstStones.ListStyle = fmListStyleOption
    Set lstStonesEvents = lstStones

    AddLabel Tr("2. Yerle{s}im T{u}r{u}"), 12, 152, 230, 14, True
    Set cmbLayoutMode = AddCombo(12, 168, 235)
    With cmbLayoutMode
        .AddItem Tr("Do{g}al Kar{i}{s}{i}k - S{i}k")
        .AddItem Tr("Do{g}al Kar{i}{s}{i}k - Seyrek")
        .AddItem Tr("Serbest Kar{i}{s}{i}m")
        .AddItem Tr("Yo{g}undan Seyre{g}e Ge{c}i{s}")
        .AddItem Tr("B{u}y{u}kten K{u}{c}{u}{g}e Ge{c}i{s}")
        .AddItem Tr("{C}apraz S{i}ralar")
        .AddItem Tr("Kenar ve {I}{c} Dolgu")
        .AddItem Tr("Dairesel (Halka) Dizim")
        .AddItem Tr("Spiral Dizim")
        .AddItem Tr("Merkezden D{i}{s}a (I{s}{i}nsal)")
        .AddItem Tr("{C}ift {C}izgi Takibi")
        .AddItem Tr("{C}izgi Takibi")
        .AddItem Tr("S{i}n{i}r Takibi")
        .AddItem Tr("D{u}zenli Izgara")
        .AddItem Tr("Bal Pete{g}i")
    End With
    Set cmbModeEvents = cmbLayoutMode

    Set lblModeDesc = AddLabel("", 12, 194, 235, 34)
    lblModeDesc.ForeColor = &H50585C

    ' Common settings (Left lower)
    AddLabel Tr("3. Temel {O}l{c}{u} ve {C}{i}kt{i} Ayarlar{i}"), 12, 232, 235, 14, True
    AddLabel Tr("Ta{s}lar aras{i} bo{s}luk (mm):"), 12, 252, 145, 14
    Set txtGapMm = AddTextBox("0.4", 168, 249, 79, 18)

    AddLabel Tr("Kenar pay{i} (mm):"), 12, 274, 145, 14
    Set txtEdgeGapMm = AddTextBox("0.8", 168, 271, 79, 18)

    AddLabel Tr("Mesafe esas{i}:"), 12, 298, 90, 14
    Set optBasisHole = Me.Controls.Add("Forms.OptionButton.1")
    optBasisHole.Left = 98: optBasisHole.Top = 295: optBasisHole.Width = 75: optBasisHole.Height = 18
    optBasisHole.Caption = Tr("Delik"): optBasisHole.GroupName = "grpBasis": optBasisHole.Value = True
    Set optBasisStone = Me.Controls.Add("Forms.OptionButton.1")
    optBasisStone.Left = 175: optBasisStone.Top = 295: optBasisStone.Width = 72: optBasisStone.Height = 18
    optBasisStone.Caption = Tr("Ta{s}"): optBasisStone.GroupName = "grpBasis"

    AddLabel Tr("Katman {c}{i}kt{i}s{i}:"), 12, 320, 90, 14
    Set optOutBoth = Me.Controls.Add("Forms.OptionButton.1")
    optOutBoth.Left = 98: optOutBoth.Top = 317: optOutBoth.Width = 54: optOutBoth.Height = 18
    optOutBoth.Caption = Tr("{I}kisi"): optOutBoth.GroupName = "grpOut": optOutBoth.Value = True
    Set optOutHoles = Me.Controls.Add("Forms.OptionButton.1")
    optOutHoles.Left = 152: optOutHoles.Top = 317: optOutHoles.Width = 52: optOutHoles.Height = 18
    optOutHoles.Caption = Tr("Delik"): optOutHoles.GroupName = "grpOut"
    Set optOutStones = Me.Controls.Add("Forms.OptionButton.1")
    optOutStones.Left = 204: optOutStones.Top = 317: optOutStones.Width = 46: optOutStones.Height = 18
    optOutStones.Caption = Tr("Ta{s}"): optOutStones.GroupName = "grpOut"

    ' Right column: Mode-specific controls
    AddLabel Tr("4. Se{c}ili T{u}re {O}zel Ayarlar"), 264, 10, 250, 14, True

    Set lblSingleStone = AddLabel(Tr("Kullan{i}lacak tek ta{s} boyu:"), 264, 32, 250, 14)
    Set cmbSingleStone = AddCombo(264, 48, 250)

    Set lblDensity = AddLabel(Tr("Yo{g}unluk (%10 - 100):"), 264, 32, 160, 14)
    Set txtDensity = AddTextBox("55", 434, 29, 80, 18)

    Set lblSeed = AddLabel(Tr("Varyasyon tohumu:"), 264, 76, 120, 14)
    Set txtSeed = AddTextBox("1", 388, 73, 55, 18)
    Set btnNewSeed = Me.Controls.Add("Forms.CommandButton.1")
    btnNewSeed.Left = 448: btnNewSeed.Top = 72: btnNewSeed.Width = 66: btnNewSeed.Height = 20
    btnNewSeed.Caption = Tr("Yeni")

    Set lblGradDir = AddLabel(Tr("Ge{c}i{s} y{o}n{u}:"), 264, 32, 100, 14)
    Set cmbGradDir = AddCombo(368, 29, 146)
    cmbGradDir.AddItem Tr("Sa{g}a do{g}ru")
    cmbGradDir.AddItem Tr("Sola do{g}ru")
    cmbGradDir.AddItem Tr("A{s}a{g}{i} do{g}ru")
    cmbGradDir.AddItem Tr("Yukar{i} do{g}ru")

    Set lblStartDensity = AddLabel(Tr("Ba{s}lang{i}{c} yo{g}unlu{g}u (%):"), 264, 54, 165, 14)
    Set txtStartDensity = AddTextBox("100", 434, 51, 80, 18)
    Set lblEndDensity = AddLabel(Tr("Biti{s} yo{g}unlu{g}u (%):"), 264, 102, 165, 14)
    Set txtEndDensity = AddTextBox("20", 434, 99, 80, 18)

    Set lblAngle = AddLabel(Tr("S{i}ra a{c}{i}s{i} (-90..90{deg}):"), 264, 76, 165, 14)
    Set txtAngle = AddTextBox("45", 434, 73, 80, 18)
    Set lblRowGap = AddLabel(Tr("Sat{i}rlar aras{i} bo{s}luk (mm):"), 264, 100, 165, 14)
    Set txtRowGap = AddTextBox("1.0", 434, 97, 80, 18)

    Set lblRingGap = AddLabel(Tr("S{i}ralar aras{i} bo{s}luk (mm):"), 264, 76, 165, 14)
    Set txtRingGap = AddTextBox("0.8", 434, 73, 80, 18)
    Set lblCenterX = AddLabel(Tr("Merkez X kayd{i}rma (%):"), 264, 100, 165, 14)
    Set txtCenterX = AddTextBox("0", 434, 97, 80, 18)
    Set lblCenterY = AddLabel(Tr("Merkez Y kayd{i}rma (%):"), 264, 124, 165, 14)
    Set txtCenterY = AddTextBox("0", 434, 121, 80, 18)

    Set lblRadialDir = AddLabel(Tr("I{s}{i}nsal yo{g}unluk y{o}n{u}:"), 264, 54, 130, 14)
    Set cmbRadialDir = AddCombo(394, 51, 120)
    cmbRadialDir.AddItem Tr("Merkez s{i}k -> d{i}{s} seyrek")
    cmbRadialDir.AddItem Tr("Merkez seyrek -> d{i}{s} s{i}k")
    cmbRadialDir.AddItem Tr("Dengeli {i}{s}{i}nsal")

    Set lblLineOffset = AddLabel(Tr("{C}izgiden uzakl{i}k (mm):"), 264, 76, 165, 14)
    Set txtLineOffset = AddTextBox("1.0", 434, 73, 80, 18)
    Set lblDoubleSide = AddLabel(Tr("{C}izgi taraf{i}:"), 264, 100, 100, 14)
    Set cmbDoubleSide = AddCombo(368, 97, 146)
    cmbDoubleSide.AddItem Tr("{I}ki taraf")
    cmbDoubleSide.AddItem Tr("Tek taraf (Sol / {I}{c})")
    cmbDoubleSide.AddItem Tr("Tek taraf (Sa{g} / D{i}{s})")

    Set lblBorderStone = AddLabel(Tr("Kenar s{i}ras{i} ta{s}{i}:"), 264, 32, 120, 14)
    Set cmbBorderStone = AddCombo(388, 29, 126)
    Set lblFillType = AddLabel(Tr("{I}{c} dolgu t{u}r{u}:"), 264, 56, 120, 14)
    Set cmbFillType = AddCombo(388, 53, 126)
    cmbFillType.AddItem Tr("Do{g}al Kar{i}{s}{i}k")
    cmbFillType.AddItem Tr("D{u}zenli Izgara")
    cmbFillType.AddItem Tr("Bal Pete{g}i")
    Set cmbFillTypeEvents = cmbFillType
    Set lblFillStone = AddLabel(Tr("{I}{c} dolgu ta{s}{i}:"), 264, 80, 120, 14)
    Set cmbFillStone = AddCombo(388, 77, 126)

    ' Report area (Right lower)
    AddLabel Tr("5. Ta{s} {O}zeti ve {I}hlal Kontrol{u}"), 264, 152, 250, 14, True
    Set txtReport = Me.Controls.Add("Forms.TextBox.1")
    txtReport.Left = 264: txtReport.Top = 168: txtReport.Width = 250: txtReport.Height = 172
    txtReport.MultiLine = True
    txtReport.Locked = True
    txtReport.ScrollBars = fmScrollBarsVertical

    ' Bottom action buttons
    Set btnApply = Me.Controls.Add("Forms.CommandButton.1")
    btnApply.Left = 12: btnApply.Top = 352: btnApply.Width = 175: btnApply.Height = 28
    btnApply.Caption = Tr("Ta{s}lar{i} Hesapla ve {C}izdir")
    btnApply.Font.Bold = True

    Set btnExportSvg = Me.Controls.Add("Forms.CommandButton.1")
    btnExportSvg.Left = 194: btnExportSvg.Top = 352: btnExportSvg.Width = 112: btnExportSvg.Height = 28
    btnExportSvg.Caption = Tr("Web'e SVG Kaydet")

    Set btnImportCut = Me.Controls.Add("Forms.CommandButton.1")
    btnImportCut.Left = 312: btnImportCut.Top = 352: btnImportCut.Width = 122: btnImportCut.Height = 28
    btnImportCut.Caption = Tr("Kesim {I}{c}e Aktar")

    Set btnClose = Me.Controls.Add("Forms.CommandButton.1")
    btnClose.Left = 440: btnClose.Top = 352: btnClose.Width = 74: btnClose.Height = 28
    btnClose.Caption = "Kapat"
End Sub

Private Sub RefreshStoneDropdowns()
    Dim i As Long
    Dim prevSingle As String, prevBorder As String, prevFill As String
    prevSingle = cmbSingleStone.Text
    prevBorder = cmbBorderStone.Text
    prevFill = cmbFillStone.Text

    cmbSingleStone.Clear
    cmbBorderStone.Clear
    cmbFillStone.Clear

    For i = 0 To lstStones.ListCount - 1
        If lstStones.Selected(i) Then
            Dim itemTxt As String
            itemTxt = mCatalog(i).SsCode & " (" & Format$(mCatalog(i).StoneDiameter, "0.0") & " mm)"
            cmbSingleStone.AddItem itemTxt
            cmbBorderStone.AddItem itemTxt
            cmbFillStone.AddItem itemTxt
        End If
    Next i

    If cmbSingleStone.ListCount > 0 Then
        cmbSingleStone.ListIndex = FindMatchIndex(cmbSingleStone, prevSingle, 0)
        cmbBorderStone.ListIndex = FindMatchIndex(cmbBorderStone, prevBorder, cmbBorderStone.ListCount - 1)
        cmbFillStone.ListIndex = FindMatchIndex(cmbFillStone, prevFill, 0)
    End If
End Sub

Private Function FindMatchIndex(ByVal cb As MSForms.ComboBox, ByVal targetText As String, ByVal fallbackIdx As Long) As Long
    Dim i As Long
    For i = 0 To cb.ListCount - 1
        If cb.List(i) = targetText Then
            FindMatchIndex = i
            Exit Function
        End If
    Next i
    If fallbackIdx >= 0 And fallbackIdx < cb.ListCount Then
        FindMatchIndex = fallbackIdx
    Else
        FindMatchIndex = 0
    End If
End Function

Private Sub UpdateVisibleModeControls()
    Dim idx As Long, mId As String
    idx = cmbLayoutMode.ListIndex
    If idx < 0 Then idx = 0
    mId = mModeIds(idx)
    lblModeDesc.Caption = mModeDescs(idx)

    Dim showSingle As Boolean, showDensity As Boolean, showSeed As Boolean
    Dim showGrad As Boolean, showGradDens As Boolean, showDiag As Boolean
    Dim showCenter As Boolean, showRingGap As Boolean, showRadial As Boolean
    Dim showDouble As Boolean, showBorderFill As Boolean

    showSingle = (mId = "line" Or mId = "double-line" Or mId = "contour" Or mId = "grid" Or mId = "honeycomb" Or mId = "diagonal-rows" Or mId = "circular" Or mId = "spiral")
    showDensity = (mId = "natural-sparse" Or mId = "free-mix" Or mId = "radial-outward")
    showSeed = (mId = "natural-mixed" Or mId = "natural-sparse" Or mId = "free-mix" Or mId = "density-gradient" Or mId = "size-gradient" Or mId = "radial-outward" Or (mId = "border-fill" And cmbFillType.ListIndex = 0))
    showGrad = (mId = "density-gradient" Or mId = "size-gradient")
    showGradDens = (mId = "density-gradient")
    showDiag = (mId = "diagonal-rows")
    showCenter = (mId = "circular" Or mId = "spiral" Or mId = "radial-outward")
    showRingGap = (mId = "circular" Or mId = "spiral")
    showRadial = (mId = "radial-outward")
    showDouble = (mId = "double-line")
    showBorderFill = (mId = "border-fill")

    lblSingleStone.Visible = showSingle: cmbSingleStone.Visible = showSingle
    lblDensity.Visible = showDensity: txtDensity.Visible = showDensity
    lblSeed.Visible = showSeed: txtSeed.Visible = showSeed: btnNewSeed.Visible = showSeed
    lblGradDir.Visible = showGrad: cmbGradDir.Visible = showGrad
    lblStartDensity.Visible = showGradDens: txtStartDensity.Visible = showGradDens
    lblEndDensity.Visible = showGradDens: txtEndDensity.Visible = showGradDens
    lblAngle.Visible = showDiag: txtAngle.Visible = showDiag
    lblRowGap.Visible = showDiag: txtRowGap.Visible = showDiag
    lblRingGap.Visible = showRingGap: txtRingGap.Visible = showRingGap
    lblCenterX.Visible = showCenter: txtCenterX.Visible = showCenter
    lblCenterY.Visible = showCenter: txtCenterY.Visible = showCenter
    lblRadialDir.Visible = showRadial: cmbRadialDir.Visible = showRadial
    lblLineOffset.Visible = showDouble: txtLineOffset.Visible = showDouble
    lblDoubleSide.Visible = showDouble: cmbDoubleSide.Visible = showDouble
    lblBorderStone.Visible = showBorderFill: cmbBorderStone.Visible = showBorderFill
    lblFillType.Visible = showBorderFill: cmbFillType.Visible = showBorderFill
    lblFillStone.Visible = (showBorderFill And cmbFillType.ListIndex > 0)
    cmbFillStone.Visible = lblFillStone.Visible

    If mId = "free-mix" Or mId = "radial-outward" Then
        If Val(Replace$(txtDensity.Text, ",", ".")) = 55# Then txtDensity.Text = "75"
    ElseIf mId = "natural-sparse" Then
        If Val(Replace$(txtDensity.Text, ",", ".")) = 75# Then txtDensity.Text = "55"
    End If
End Sub

Private Sub cmbModeEvents_Change()
    UpdateVisibleModeControls
End Sub

Private Sub cmbFillTypeEvents_Change()
    UpdateVisibleModeControls
End Sub

Private Sub lstStonesEvents_Change()
    RefreshStoneDropdowns
End Sub

Private Sub btnNewSeed_Click()
    Dim curSeed As Long
    curSeed = CLng(Val(txtSeed.Text))
    If curSeed < 1 Then curSeed = 1
    txtSeed.Text = CStr(curSeed + 1)
End Sub

Private Sub btnExportSvg_Click()
    ExportSelectionToWebSvg
End Sub

Private Sub btnImportCut_Click()
    ImportCutFileIntoCorel
End Sub

Private Sub btnClose_Click()
    Unload Me
End Sub

Private Function ParseNum(ByVal s As String, ByVal fallback As Double) As Double
    Dim clean As String
    clean = Trim$(Replace$(s, ",", "."))
    If IsNumeric(clean) Then ParseNum = Val(clean) Else ParseNum = fallback
End Function

Private Sub CollectSelectedCatalog(ByRef selSpecs() As StoneSizeSpec, ByRef origIndices() As Long, ByRef selCount As Long)
    Dim i As Long
    selCount = 0
    ReDim selSpecs(0 To UBound(mCatalog))
    ReDim origIndices(0 To UBound(mCatalog))
    For i = 0 To lstStones.ListCount - 1
        If lstStones.Selected(i) Then
            selSpecs(selCount) = mCatalog(i)
            origIndices(selCount) = i
            selCount = selCount + 1
        End If
    Next i
    If selCount > 0 Then
        ReDim Preserve selSpecs(0 To selCount - 1)
        ReDim Preserve origIndices(0 To selCount - 1)
    End If
End Sub

Private Sub btnApply_Click()
    Dim geom As ExtractedGeometry
    Dim selSpecs() As StoneSizeSpec, origIndices() As Long, selCount As Long
    Dim st As LayoutSettings
    Dim stones() As PlacedStone, report As LayoutReport
    Dim i As Long, summary As String

    CollectSelectedCatalog selSpecs, origIndices, selCount
    If selCount = 0 Then
        MsgBox Tr("En az bir ta{s} boyu se{c}in."), vbExclamation, "Rhinestone Studio Pro"
        Exit Sub
    End If

    If Not ExtractGeometryFromSelection(geom, 0.35) Then
        MsgBox Tr("{O}nce CorelDRAW sayfas{i}nda bir veya daha fazla vekt{o}r {s}ekil se{c}in."), vbExclamation, "Rhinestone Studio Pro"
        Exit Sub
    End If

    st = DefaultLayoutSettings()
    st.LayoutMode = mModeIds(IIf(cmbLayoutMode.ListIndex >= 0, cmbLayoutMode.ListIndex, 0))
    st.GapMm = MaxDbl(0#, ParseNum(txtGapMm.Text, 0.4))
    st.EdgeGapMm = MaxDbl(0#, ParseNum(txtEdgeGapMm.Text, 0.8))
    st.GapBasis = IIf(optBasisStone.Value, "stone", "hole")
    st.Seed = CLng(MaxDbl(1#, ParseNum(txtSeed.Text, 1#)))
    st.DensityPct = ClampDbl(ParseNum(txtDensity.Text, 55#), 10#, 100#)
    st.StartDensityPct = ClampDbl(ParseNum(txtStartDensity.Text, 100#), 10#, 100#)
    st.EndDensityPct = ClampDbl(ParseNum(txtEndDensity.Text, 20#), 10#, 100#)
    st.DiagonalAngleDeg = ClampDbl(ParseNum(txtAngle.Text, 45#), -90#, 90#)
    st.RowGapMm = MaxDbl(0#, ParseNum(txtRowGap.Text, 1#))
    st.RingGapMm = MaxDbl(0#, ParseNum(txtRingGap.Text, 0.8))
    st.CenterOffsetXPct = ClampDbl(ParseNum(txtCenterX.Text, 0#), -50#, 50#)
    st.CenterOffsetYPct = ClampDbl(ParseNum(txtCenterY.Text, 0#), -50#, 50#)
    st.LineOffsetMm = MaxDbl(0#, ParseNum(txtLineOffset.Text, 1#))

    Select Case cmbGradDir.ListIndex
        Case 1: st.GradientDirection = "left"
        Case 2: st.GradientDirection = "down"
        Case 3: st.GradientDirection = "up"
        Case Else: st.GradientDirection = "right"
    End Select

    Select Case cmbRadialDir.ListIndex
        Case 1: st.RadialDirection = "edge-dense"
        Case 2: st.RadialDirection = "uniform"
        Case Else: st.RadialDirection = "center-dense"
    End Select

    Select Case cmbDoubleSide.ListIndex
        Case 1: st.DoubleLineSide = "left"
        Case 2: st.DoubleLineSide = "right"
        Case Else: st.DoubleLineSide = "both"
    End Select

    Select Case cmbFillType.ListIndex
        Case 1: st.BorderFillType = "grid"
        Case 2: st.BorderFillType = "honeycomb"
        Case Else: st.BorderFillType = "natural-mixed"
    End Select

    If cmbSingleStone.ListIndex >= 0 And cmbSingleStone.ListIndex < selCount Then
        st.SingleSizeIndex = origIndices(cmbSingleStone.ListIndex)
    Else
        st.SingleSizeIndex = origIndices(0)
    End If

    If cmbBorderStone.ListIndex >= 0 And cmbBorderStone.ListIndex < selCount Then
        st.BorderSizeIndex = origIndices(cmbBorderStone.ListIndex)
    Else
        st.BorderSizeIndex = origIndices(selCount - 1)
    End If

    If cmbFillStone.ListIndex >= 0 And cmbFillStone.ListIndex < selCount Then
        st.FillSizeIndex = origIndices(cmbFillStone.ListIndex)
    Else
        st.FillSizeIndex = origIndices(0)
    End If

    If optOutHoles.Value Then
        st.OutputTarget = "holes"
    ElseIf optOutStones.Value Then
        st.OutputTarget = "stones"
    Else
        st.OutputTarget = "both"
    End If

    CalculateLayout geom, selSpecs, origIndices, st, stones, report

    If report.TotalStones > 0 Then
        RenderStonesToDocument stones, report.TotalStones, st.OutputTarget
    End If

    summary = Tr("Toplam ta{s}: ") & CStr(report.TotalStones) & vbCrLf
    For i = 0 To selCount - 1
        summary = summary & "  - " & selSpecs(i).SsCode & " (" & Format$(selSpecs(i).StoneDiameter, "0.0") & "/" & Format$(selSpecs(i).HoleDiameter, "0.0") & " mm): " & CStr(report.CountsBySize(origIndices(i))) & vbCrLf
    Next i
    summary = summary & vbCrLf & Tr("Ta{s} aral{i}{g}{i} ihlali: ") & CStr(report.StoneViolations) & vbCrLf
    summary = summary & Tr("Delik aral{i}{g}{i} ihlali: ") & CStr(report.HoleViolations) & vbCrLf
    If report.HasBoundaryCheck Then
        summary = summary & Tr("Kenar ihlali (Ta{s}/Delik): ") & CStr(report.StoneBoundaryViolations) & " / " & CStr(report.HoleBoundaryViolations) & vbCrLf
    Else
        summary = summary & Tr("Kenar kontrol{u}: {C}izgi modunda uygulanmaz.") & vbCrLf
    End If
    If Len(report.WarningText) > 0 Then
        summary = summary & vbCrLf & Tr("Not: ") & report.WarningText
    End If
    txtReport.Text = summary
End Sub
