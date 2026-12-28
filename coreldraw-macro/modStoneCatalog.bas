Attribute VB_Name = "modStoneCatalog"
Option Explicit

Public Type Point2D
    x As Double
    y As Double
End Type

Public Type StoneSizeSpec
    Id As String
    SsCode As String
    Label As String
    StoneDiameter As Double
    HoleDiameter As Double
    ColorR As Long
    ColorG As Long
    ColorB As Long
End Type

Public Type PlacedStone
    x As Double
    y As Double
    SizeIndex As Long
    SizeId As String
    SsCode As String
    StoneDiameter As Double
    HoleDiameter As Double
    ColorR As Long
    ColorG As Long
    ColorB As Long
End Type

Public Type LayoutSettings
    LayoutMode As String
    GapMm As Double
    EdgeGapMm As Double
    GapBasis As String          ' "hole" veya "stone"
    StepMm As Double
    Seed As Long
    DensityPct As Double        ' 10 - 100
    GradientDirection As String ' "right", "left", "down", "up"
    StartDensityPct As Double   ' 10 - 100
    EndDensityPct As Double     ' 10 - 100
    DiagonalAngleDeg As Double  ' -90 - 90
    RowGapMm As Double          ' >= 0
    RingGapMm As Double         ' >= 0
    CenterOffsetXPct As Double  ' -50 - 50
    CenterOffsetYPct As Double  ' -50 - 50
    RadialDirection As String   ' "center-dense", "edge-dense", "uniform"
    LineOffsetMm As Double      ' >= 0
    DoubleLineSide As String    ' "both", "left", "right"
    BorderSizeIndex As Long
    BorderFillType As String    ' "natural-mixed", "grid", "honeycomb"
    FillSizeIndex As Long
    SingleSizeIndex As Long
    OutputTarget As String      ' "both", "holes", "stones"
End Type

Public Type LayoutReport
    TotalStones As Long
    StoneViolations As Long
    HoleViolations As Long
    StoneBoundaryViolations As Long
    HoleBoundaryViolations As Long
    HasBoundaryCheck As Boolean
    WarningText As String
    CountsBySize() As Long
End Type

' Pure 7-bit ASCII source with ChrW$ translation so Turkish glyphs never corrupt
' across Turkish (CP1254), English (CP1252), or UTF-8 Windows VBA environments.
Public Function Tr(ByVal text As String) As String
    Dim s As String
    s = text
    s = Replace$(s, "{S}", ChrW$(350))
    s = Replace$(s, "{s}", ChrW$(351))
    s = Replace$(s, "{G}", ChrW$(286))
    s = Replace$(s, "{g}", ChrW$(287))
    s = Replace$(s, "{U}", ChrW$(220))
    s = Replace$(s, "{u}", ChrW$(252))
    s = Replace$(s, "{O}", ChrW$(214))
    s = Replace$(s, "{o}", ChrW$(246))
    s = Replace$(s, "{C}", ChrW$(199))
    s = Replace$(s, "{c}", ChrW$(231))
    s = Replace$(s, "{I}", ChrW$(304))
    s = Replace$(s, "{i}", ChrW$(305))
    s = Replace$(s, "{deg}", ChrW$(176))
    s = Replace$(s, "{cr}", vbCrLf)
    Tr = s
End Function

Public Sub GetDefaultCatalog(ByRef catalog() As StoneSizeSpec)
    ReDim catalog(0 To 6)

    catalog(0).Id = "ss6"
    catalog(0).SsCode = "SS6"
    catalog(0).Label = Tr("{C}ok K{u}{c}{u}k")
    catalog(0).StoneDiameter = 2#
    catalog(0).HoleDiameter = 2.2
    catalog(0).ColorR = 2: catalog(0).ColorG = 132: catalog(0).ColorB = 199

    catalog(1).Id = "ss8"
    catalog(1).SsCode = "SS8"
    catalog(1).Label = Tr("Ekstra K{u}{c}{u}k")
    catalog(1).StoneDiameter = 2.4
    catalog(1).HoleDiameter = 2.6
    catalog(1).ColorR = 37: catalog(1).ColorG = 99: catalog(1).ColorB = 235

    catalog(2).Id = "ss10"
    catalog(2).SsCode = "SS10"
    catalog(2).Label = Tr("K{u}{c}{u}k")
    catalog(2).StoneDiameter = 2.8
    catalog(2).HoleDiameter = 3#
    catalog(2).ColorR = 15: catalog(2).ColorG = 118: catalog(2).ColorB = 110

    catalog(3).Id = "ss12"
    catalog(3).SsCode = "SS12"
    catalog(3).Label = Tr("Orta-K{u}{c}{u}k")
    catalog(3).StoneDiameter = 3.2
    catalog(3).HoleDiameter = 3.4
    catalog(3).ColorR = 101: catalog(3).ColorG = 163: catalog(3).ColorB = 13

    catalog(4).Id = "ss16"
    catalog(4).SsCode = "SS16"
    catalog(4).Label = "Orta"
    catalog(4).StoneDiameter = 4#
    catalog(4).HoleDiameter = 4.2
    catalog(4).ColorR = 217: catalog(4).ColorG = 119: catalog(4).ColorB = 6

    catalog(5).Id = "ss20"
    catalog(5).SsCode = "SS20"
    catalog(5).Label = Tr("B{u}y{u}k")
    catalog(5).StoneDiameter = 4.8
    catalog(5).HoleDiameter = 5#
    catalog(5).ColorR = 194: catalog(5).ColorG = 65: catalog(5).ColorB = 12

    catalog(6).Id = "ss30"
    catalog(6).SsCode = "SS30"
    catalog(6).Label = Tr("Ekstra B{u}y{u}k")
    catalog(6).StoneDiameter = 6.4
    catalog(6).HoleDiameter = 6.6
    catalog(6).ColorR = 190: catalog(6).ColorG = 18: catalog(6).ColorB = 60
End Sub

Public Function DefaultLayoutSettings() As LayoutSettings
    Dim s As LayoutSettings
    s.LayoutMode = "natural-mixed"
    s.GapMm = 0.4
    s.EdgeGapMm = 0.8
    s.GapBasis = "hole"
    s.StepMm = 1.5
    s.Seed = 1
    s.DensityPct = 55#
    s.GradientDirection = "right"
    s.StartDensityPct = 100#
    s.EndDensityPct = 20#
    s.DiagonalAngleDeg = 45#
    s.RowGapMm = 1#
    s.RingGapMm = 0.8
    s.CenterOffsetXPct = 0#
    s.CenterOffsetYPct = 0#
    s.RadialDirection = "center-dense"
    s.LineOffsetMm = 1#
    s.DoubleLineSide = "both"
    s.BorderSizeIndex = 0
    s.BorderFillType = "natural-mixed"
    s.FillSizeIndex = 0
    s.SingleSizeIndex = 0
    s.OutputTarget = "both"
    DefaultLayoutSettings = s
End Function

Public Function DiameterForBasis(ByRef spec As StoneSizeSpec, ByVal gapBasis As String) As Double
    If gapBasis = "stone" Then
        DiameterForBasis = spec.StoneDiameter
    Else
        DiameterForBasis = spec.HoleDiameter
    End If
End Function

Public Function StoneDiameterForBasis(ByRef st As PlacedStone, ByVal gapBasis As String) As Double
    If gapBasis = "stone" Then
        StoneDiameterForBasis = st.StoneDiameter
    Else
        StoneDiameterForBasis = st.HoleDiameter
    End If
End Function
