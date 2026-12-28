Attribute VB_Name = "modGeometry"
Option Explicit

Public Type PolygonRing
    Pts() As Point2D
    Count As Long
    Closed As Boolean
    Area As Double
End Type

Public Type ShapeComponent
    Outer As PolygonRing
    Holes() As PolygonRing
    HoleCount As Long
End Type

Public Type ExtractedGeometry
    Components() As ShapeComponent
    ComponentCount As Long
    OpenPaths() As PolygonRing
    OpenPathCount As Long
End Type

Public Type SpatialIndex
    MinX As Double
    MinY As Double
    CellSize As Double
    Cols As Long
    Rows As Long
    Heads() As Long
    NextIdx() As Long
    Capacity As Long
End Type

Public Const PI_VAL As Double = 3.14159265358979

Public Function MaxDbl(ByVal a As Double, ByVal b As Double) As Double
    If a >= b Then MaxDbl = a Else MaxDbl = b
End Function

Public Function MinDbl(ByVal a As Double, ByVal b As Double) As Double
    If a <= b Then MinDbl = a Else MinDbl = b
End Function

Public Function ClampDbl(ByVal v As Double, ByVal lo As Double, ByVal hi As Double) As Double
    If v < lo Then
        ClampDbl = lo
    ElseIf v > hi Then
        ClampDbl = hi
    Else
        ClampDbl = v
    End If
End Function

Public Function Distance2D(ByVal ax As Double, ByVal ay As Double, ByVal bx As Double, ByVal by As Double) As Double
    Dim dx As Double, dy As Double
    dx = bx - ax
    dy = by - ay
    Distance2D = Sqr(dx * dx + dy * dy)
End Function

Public Function SignedAreaRing(ByRef pts() As Point2D, ByVal count As Long) As Double
    Dim i As Long, j As Long
    Dim total As Double
    If count < 3 Then
        SignedAreaRing = 0#
        Exit Function
    End If
    total = 0#
    For i = 0 To count - 1
        j = (i + 1) Mod count
        total = total + (pts(i).x * pts(j).y - pts(j).x * pts(i).y)
    Next i
    SignedAreaRing = total * 0.5
End Function

Public Function PointInRing(ByVal px As Double, ByVal py As Double, ByRef pts() As Point2D, ByVal count As Long) As Boolean
    Dim i As Long, j As Long
    Dim insideFlag As Boolean
    Dim ax As Double, ay As Double, bx As Double, by As Double
    insideFlag = False
    j = count - 1
    For i = 0 To count - 1
        ax = pts(i).x: ay = pts(i).y
        bx = pts(j).x: by = pts(j).y
        If ((ay > py) <> (by > py)) Then
            If px < ((bx - ax) * (py - ay) / (by - ay) + ax) Then
                insideFlag = Not insideFlag
            End If
        End If
        j = i
    Next i
    PointInRing = insideFlag
End Function

Public Function EdgeDistanceRing(ByVal px As Double, ByVal py As Double, ByRef pts() As Point2D, ByVal count As Long, ByVal isClosed As Boolean) As Double
    Dim i As Long, lastSeg As Long, nextIdx As Long
    Dim ax As Double, ay As Double, bx As Double, by As Double
    Dim dx As Double, dy As Double, len2 As Double, t As Double
    Dim nearest As Double, d As Double
    nearest = 1E+30
    If isClosed Then lastSeg = count - 1 Else lastSeg = count - 2
    For i = 0 To lastSeg
        nextIdx = (i + 1) Mod count
        ax = pts(i).x: ay = pts(i).y
        bx = pts(nextIdx).x: by = pts(nextIdx).y
        dx = bx - ax: dy = by - ay
        len2 = dx * dx + dy * dy
        If len2 > 1E-12 Then
            t = ClampDbl(((px - ax) * dx + (py - ay) * dy) / len2, 0#, 1#)
        Else
            t = 0#
        End If
        d = Distance2D(px, py, ax + t * dx, ay + t * dy)
        If d < nearest Then nearest = d
    Next i
    EdgeDistanceRing = nearest
End Function

Public Function PointInComponent(ByVal px As Double, ByVal py As Double, ByRef comp As ShapeComponent) As Boolean
    Dim h As Long
    If Not PointInRing(px, py, comp.Outer.Pts, comp.Outer.Count) Then
        PointInComponent = False
        Exit Function
    End If
    For h = 0 To comp.HoleCount - 1
        If PointInRing(px, py, comp.Holes(h).Pts, comp.Holes(h).Count) Then
            PointInComponent = False
            Exit Function
        End If
    Next h
    PointInComponent = True
End Function

Public Function MinBoundaryDistanceComponent(ByVal px As Double, ByVal py As Double, ByRef comp As ShapeComponent) As Double
    Dim nearest As Double, d As Double, h As Long
    nearest = EdgeDistanceRing(px, py, comp.Outer.Pts, comp.Outer.Count, True)
    For h = 0 To comp.HoleCount - 1
        d = EdgeDistanceRing(px, py, comp.Holes(h).Pts, comp.Holes(h).Count, True)
        If d < nearest Then nearest = d
    Next h
    MinBoundaryDistanceComponent = nearest
End Function

Public Sub ComponentBounds(ByRef comp As ShapeComponent, ByRef minX As Double, ByRef maxX As Double, ByRef minY As Double, ByRef maxY As Double)
    Dim i As Long
    minX = 1E+30: maxX = -1E+30
    minY = 1E+30: maxY = -1E+30
    For i = 0 To comp.Outer.Count - 1
        If comp.Outer.Pts(i).x < minX Then minX = comp.Outer.Pts(i).x
        If comp.Outer.Pts(i).x > maxX Then maxX = comp.Outer.Pts(i).x
        If comp.Outer.Pts(i).y < minY Then minY = comp.Outer.Pts(i).y
        If comp.Outer.Pts(i).y > maxY Then maxY = comp.Outer.Pts(i).y
    Next i
End Sub

Public Sub GeometryBounds(ByRef geom As ExtractedGeometry, ByRef minX As Double, ByRef maxX As Double, ByRef minY As Double, ByRef maxY As Double)
    Dim i As Long, j As Long
    minX = 1E+30: maxX = -1E+30
    minY = 1E+30: maxY = -1E+30
    For i = 0 To geom.ComponentCount - 1
        For j = 0 To geom.Components(i).Outer.Count - 1
            If geom.Components(i).Outer.Pts(j).x < minX Then minX = geom.Components(i).Outer.Pts(j).x
            If geom.Components(i).Outer.Pts(j).x > maxX Then maxX = geom.Components(i).Outer.Pts(j).x
            If geom.Components(i).Outer.Pts(j).y < minY Then minY = geom.Components(i).Outer.Pts(j).y
            If geom.Components(i).Outer.Pts(j).y > maxY Then maxY = geom.Components(i).Outer.Pts(j).y
        Next j
    Next i
    For i = 0 To geom.OpenPathCount - 1
        For j = 0 To geom.OpenPaths(i).Count - 1
            If geom.OpenPaths(i).Pts(j).x < minX Then minX = geom.OpenPaths(i).Pts(j).x
            If geom.OpenPaths(i).Pts(j).x > maxX Then maxX = geom.OpenPaths(i).Pts(j).x
            If geom.OpenPaths(i).Pts(j).y < minY Then minY = geom.OpenPaths(i).Pts(j).y
            If geom.OpenPaths(i).Pts(j).y > maxY Then maxY = geom.OpenPaths(i).Pts(j).y
        Next j
    Next i
End Sub

Public Sub InitSpatialIndex(ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double, ByVal cellSize As Double, ByVal initialCapacity As Long)
    Dim cols As Long, rows As Long, i As Long
    Dim safeCell As Double
    safeCell = MaxDbl(0.5, cellSize)
    cols = Int((maxX - minX) / safeCell) + 3
    rows = Int((maxY - minY) / safeCell) + 3
    If cols < 1 Then cols = 1
    If rows < 1 Then rows = 1
    Do While CDbl(cols) * CDbl(rows) > 150000#
        safeCell = safeCell * 1.5
        cols = Int((maxX - minX) / safeCell) + 3
        rows = Int((maxY - minY) / safeCell) + 3
    Loop
    idx.MinX = minX - safeCell
    idx.MinY = minY - safeCell
    idx.CellSize = safeCell
    idx.Cols = cols
    idx.Rows = rows
    ReDim idx.Heads(0 To cols * rows - 1)
    For i = 0 To cols * rows - 1
        idx.Heads(i) = -1
    Next i
    idx.Capacity = IIf(initialCapacity < 128, 128, initialCapacity)
    ReDim idx.NextIdx(0 To idx.Capacity - 1)
End Sub

Public Sub SpatialIndexAdd(ByRef idx As SpatialIndex, ByVal stoneIndex As Long, ByVal x As Double, ByVal y As Double)
    Dim cx As Long, cy As Long, cell As Long
    If stoneIndex >= idx.Capacity Then
        idx.Capacity = idx.Capacity * 2
        ReDim Preserve idx.NextIdx(0 To idx.Capacity - 1)
    End If
    cx = Int((x - idx.MinX) / idx.CellSize)
    cy = Int((y - idx.MinY) / idx.CellSize)
    If cx < 0 Then cx = 0
    If cx >= idx.Cols Then cx = idx.Cols - 1
    If cy < 0 Then cy = 0
    If cy >= idx.Rows Then cy = idx.Rows - 1
    cell = cy * idx.Cols + cx
    idx.NextIdx(stoneIndex) = idx.Heads(cell)
    idx.Heads(cell) = stoneIndex
End Sub

Public Function Atan2Dbl(ByVal y As Double, ByVal x As Double) As Double
    If x > 0# Then
        Atan2Dbl = Atn(y / x)
    ElseIf x < 0# Then
        If y >= 0# Then Atan2Dbl = Atn(y / x) + PI_VAL Else Atan2Dbl = Atn(y / x) - PI_VAL
    ElseIf y > 0# Then
        Atan2Dbl = PI_VAL * 0.5
    ElseIf y < 0# Then
        Atan2Dbl = -PI_VAL * 0.5
    Else
        Atan2Dbl = 0#
    End If
End Function

Public Sub BuildOffsetRing(ByRef ring As PolygonRing, ByVal offsetDist As Double, ByVal inward As Boolean, ByRef outRing As PolygonRing)
    Dim n As Long, i As Long, prevIdx As Long, s As Long, steps As Long
    Dim ccw As Boolean, normalSign As Double
    Dim nx() As Double, ny() As Double
    Dim dx As Double, dy As Double, segLen As Double
    Dim dotV As Double, denom As Double, crossN As Double
    Dim isConvexTurn As Boolean, scale As Double, mx As Double, my As Double, miterLen As Double
    Dim a1 As Double, da As Double, ang As Double
    Dim rawPts() As Point2D, rawCount As Long, cap As Long

    n = ring.Count
    outRing.Count = 0
    outRing.Closed = True
    If n < 3 Then Exit Sub

    ccw = (SignedAreaRing(ring.Pts, n) > 0#)
    normalSign = IIf(ccw, 1#, -1#) * IIf(inward, 1#, -1#)

    ReDim nx(0 To n - 1)
    ReDim ny(0 To n - 1)
    For i = 0 To n - 1
        dx = ring.Pts((i + 1) Mod n).x - ring.Pts(i).x
        dy = ring.Pts((i + 1) Mod n).y - ring.Pts(i).y
        segLen = Sqr(dx * dx + dy * dy)
        If segLen > 1E-10 Then
            nx(i) = (-dy / segLen) * normalSign
            ny(i) = (dx / segLen) * normalSign
        End If
    Next i

    cap = n * 4 + 16
    ReDim rawPts(0 To cap - 1)
    rawCount = 0

    For i = 0 To n - 1
        prevIdx = (i - 1 + n) Mod n
        dotV = nx(prevIdx) * nx(i) + ny(prevIdx) * ny(i)
        denom = 1# + dotV
        crossN = nx(prevIdx) * ny(i) - ny(prevIdx) * nx(i)
        isConvexTurn = (crossN * normalSign > 0#)

        If denom > 1E-6 Then
            scale = offsetDist / denom
            mx = ring.Pts(i).x + (nx(prevIdx) + nx(i)) * scale
            my = ring.Pts(i).y + (ny(prevIdx) + ny(i)) * scale
            miterLen = Distance2D(ring.Pts(i).x, ring.Pts(i).y, mx, my)
            If miterLen <= offsetDist * 2.2 Then
                AppendCleanPoint rawPts, rawCount, cap, mx, my
                GoTo NextVertex
            End If
        End If

        If isConvexTurn Then
            a1 = Atan2Dbl(ny(prevIdx), nx(prevIdx))
            da = Atan2Dbl(ny(i), nx(i)) - a1
            If normalSign > 0# And da < 0# Then da = da + 2# * PI_VAL
            If normalSign < 0# And da > 0# Then da = da - 2# * PI_VAL
            steps = Int(Abs(da) / (PI_VAL / 8#)) + 1
            If steps < 2 Then steps = 2
            For s = 0 To steps
                ang = a1 + (da * s) / steps
                AppendCleanPoint rawPts, rawCount, cap, ring.Pts(i).x + Cos(ang) * offsetDist, ring.Pts(i).y + Sin(ang) * offsetDist
            Next s
        Else
            AppendCleanPoint rawPts, rawCount, cap, ring.Pts(i).x + nx(prevIdx) * offsetDist, ring.Pts(i).y + ny(prevIdx) * offsetDist
            AppendCleanPoint rawPts, rawCount, cap, ring.Pts(i).x + nx(i) * offsetDist, ring.Pts(i).y + ny(i) * offsetDist
        End If
NextVertex:
    Next i

    If rawCount > 2 Then
        If Distance2D(rawPts(0).x, rawPts(0).y, rawPts(rawCount - 1).x, rawPts(rawCount - 1).y) <= 0.0001 Then
            rawCount = rawCount - 1
        End If
    End If

    If rawCount >= 3 Then
        ReDim Preserve rawPts(0 To rawCount - 1)
        outRing.Pts = rawPts
        outRing.Count = rawCount
        outRing.Area = Abs(SignedAreaRing(rawPts, rawCount))
    End If
End Sub

Public Sub BuildOpenOffsetPolyline(ByRef path As PolygonRing, ByVal offsetDist As Double, ByVal sideSign As Long, ByRef outPath As PolygonRing)
    Dim n As Long, i As Long, segCount As Long, s As Long, steps As Long
    Dim nx() As Double, ny() As Double
    Dim dx As Double, dy As Double, segLen As Double
    Dim dotV As Double, denom As Double, crossN As Double, isOuterCorner As Boolean
    Dim scale As Double, mx As Double, my As Double, miterLen As Double
    Dim a1 As Double, da As Double, ang As Double
    Dim rawPts() As Point2D, rawCount As Long, cap As Long

    n = path.Count
    outPath.Count = 0
    outPath.Closed = False
    If n < 2 Then Exit Sub

    ReDim nx(0 To n - 2)
    ReDim ny(0 To n - 2)
    segCount = 0
    For i = 0 To n - 2
        dx = path.Pts(i + 1).x - path.Pts(i).x
        dy = path.Pts(i + 1).y - path.Pts(i).y
        segLen = Sqr(dx * dx + dy * dy)
        If segLen > 1E-9 Then
            nx(segCount) = (-dy / segLen) * CDbl(sideSign)
            ny(segCount) = (dx / segLen) * CDbl(sideSign)
            segCount = segCount + 1
        End If
    Next i
    If segCount = 0 Then Exit Sub

    cap = n * 4 + 16
    ReDim rawPts(0 To cap - 1)
    rawCount = 0

    AppendCleanPoint rawPts, rawCount, cap, path.Pts(0).x + nx(0) * offsetDist, path.Pts(0).y + ny(0) * offsetDist

    For i = 1 To segCount - 1
        dotV = nx(i - 1) * nx(i) + ny(i - 1) * ny(i)
        denom = 1# + dotV
        crossN = nx(i - 1) * ny(i) - ny(i - 1) * nx(i)
        isOuterCorner = (crossN * CDbl(sideSign) < 0#)

        If denom > 1E-6 Then
            scale = offsetDist / denom
            mx = path.Pts(i).x + (nx(i - 1) + nx(i)) * scale
            my = path.Pts(i).y + (ny(i - 1) + ny(i)) * scale
            miterLen = Distance2D(path.Pts(i).x, path.Pts(i).y, mx, my)
            If miterLen <= offsetDist * 2.2 Then
                AppendCleanPoint rawPts, rawCount, cap, mx, my
                GoTo NextOpenCorner
            End If
        End If

        If isOuterCorner Then
            a1 = Atan2Dbl(ny(i - 1), nx(i - 1))
            da = Atan2Dbl(ny(i), nx(i)) - a1
            If sideSign > 0 And da > 0# Then da = da - 2# * PI_VAL
            If sideSign < 0 And da < 0# Then da = da + 2# * PI_VAL
            steps = Int(Abs(da) / (PI_VAL / 8#)) + 1
            If steps < 2 Then steps = 2
            For s = 0 To steps
                ang = a1 + (da * s) / steps
                AppendCleanPoint rawPts, rawCount, cap, path.Pts(i).x + Cos(ang) * offsetDist, path.Pts(i).y + Sin(ang) * offsetDist
            Next s
        Else
            AppendCleanPoint rawPts, rawCount, cap, path.Pts(i).x + nx(i - 1) * offsetDist, path.Pts(i).y + ny(i - 1) * offsetDist
            AppendCleanPoint rawPts, rawCount, cap, path.Pts(i).x + nx(i) * offsetDist, path.Pts(i).y + ny(i) * offsetDist
        End If
NextOpenCorner:
    Next i

    AppendCleanPoint rawPts, rawCount, cap, path.Pts(n - 1).x + nx(segCount - 1) * offsetDist, path.Pts(n - 1).y + ny(segCount - 1) * offsetDist

    If rawCount >= 2 Then
        ReDim Preserve rawPts(0 To rawCount - 1)
        outPath.Pts = rawPts
        outPath.Count = rawCount
    End If
End Sub

Private Sub AppendCleanPoint(ByRef pts() As Point2D, ByRef count As Long, ByRef cap As Long, ByVal x As Double, ByVal y As Double)
    If count > 0 Then
        If Distance2D(pts(count - 1).x, pts(count - 1).y, x, y) <= 0.0001 Then Exit Sub
    End If
    If count >= cap Then
        cap = cap * 2
        ReDim Preserve pts(0 To cap - 1)
    End If
    pts(count).x = x
    pts(count).y = y
    count = count + 1
End Sub

Private Sub SampleSubPath(ByVal sp As SubPath, ByVal toleranceMm As Double, ByRef outRing As PolygonRing)
    Dim seg As Segment
    Dim pts() As Point2D, count As Long, cap As Long
    Dim steps As Long, s As Long, t As Double, mt As Double
    Dim p0x As Double, p0y As Double, c1x As Double, c1y As Double, c2x As Double, c2y As Double, p1x As Double, p1y As Double
    Dim bx As Double, by As Double

    cap = 128
    ReDim pts(0 To cap - 1)
    count = 0
    outRing.Closed = sp.Closed
    outRing.Count = 0

    If sp.Segments.Count = 0 Then Exit Sub

    p0x = sp.Segments(1).StartNode.PositionX
    p0y = sp.Segments(1).StartNode.PositionY
    AppendCleanPoint pts, count, cap, p0x, p0y

    For Each seg In sp.Segments
        p0x = seg.StartNode.PositionX: p0y = seg.StartNode.PositionY
        p1x = seg.EndNode.PositionX: p1y = seg.EndNode.PositionY
        If seg.Type = cdrLineSegment Then
            AppendCleanPoint pts, count, cap, p1x, p1y
        Else
            c1x = seg.StartingControlPointX: c1y = seg.StartingControlPointY
            c2x = seg.EndingControlPointX: c2y = seg.EndingControlPointY
            steps = Int(seg.Length / MaxDbl(0.1, toleranceMm)) + 1
            If steps < 4 Then steps = 4
            If steps > 240 Then steps = 240
            For s = 1 To steps
                t = CDbl(s) / CDbl(steps)
                mt = 1# - t
                bx = mt * mt * mt * p0x + 3# * mt * mt * t * c1x + 3# * mt * t * t * c2x + t * t * t * p1x
                by = mt * mt * mt * p0y + 3# * mt * mt * t * c1y + 3# * mt * t * t * c2y + t * t * t * p1y
                AppendCleanPoint pts, count, cap, bx, by
            Next s
        End If
    Next seg

    If sp.Closed And count > 3 Then
        If Distance2D(pts(0).x, pts(0).y, pts(count - 1).x, pts(count - 1).y) <= 0.0005 Then
            count = count - 1
        End If
    End If

    If (sp.Closed And count >= 3) Or (Not sp.Closed And count >= 2) Then
        ReDim Preserve pts(0 To count - 1)
        outRing.Pts = pts
        outRing.Count = count
        If sp.Closed Then outRing.Area = Abs(SignedAreaRing(pts, count))
    End If
End Sub

Private Sub CollectShapeCurves(ByVal shp As Shape, ByVal toleranceMm As Double, ByRef closedRings() As PolygonRing, ByRef closedCount As Long, ByRef openPaths() As PolygonRing, ByRef openCount As Long)
    Dim child As Shape
    Dim workShp As Shape
    Dim crv As Curve
    Dim sp As SubPath
    Dim ring As PolygonRing
    Dim needDelete As Boolean

    If shp.Type = cdrGroupShape Then
        For Each child In shp.Shapes
            CollectShapeCurves child, toleranceMm, closedRings, closedCount, openPaths, openCount
        Next child
        Exit Sub
    End If

    needDelete = False
    If shp.Type = cdrCurveShape Then
        Set crv = shp.Curve
    Else
        Set workShp = shp.Duplicate
        On Error Resume Next
        workShp.ConvertToCurves
        If Err.Number <> 0 Then
            Err.Clear
            workShp.Delete
            On Error GoTo 0
            Exit Sub
        End If
        On Error GoTo 0
        Set crv = workShp.Curve
        needDelete = True
    End If

    If Not crv Is Nothing Then
        For Each sp In crv.SubPaths
            SampleSubPath sp, toleranceMm, ring
            If ring.Count > 0 Then
                If ring.Closed Then
                    ReDim Preserve closedRings(0 To closedCount)
                    closedRings(closedCount) = ring
                    closedCount = closedCount + 1
                Else
                    ReDim Preserve openPaths(0 To openCount)
                    openPaths(openCount) = ring
                    openCount = openCount + 1
                End If
            End If
        Next sp
    End If

    If needDelete Then workShp.Delete
End Sub

Public Function ExtractGeometryFromSelection(ByRef geom As ExtractedGeometry, Optional ByVal toleranceMm As Double = 0.35) As Boolean
    Dim doc As Document
    Dim oldUnit As cdrUnit
    Dim shp As Shape
    Dim closedRings() As PolygonRing, closedCount As Long
    Dim openPaths() As PolygonRing, openCount As Long
    Dim i As Long, j As Long, parentIdx As Long, depth As Long
    Dim tmpRing As PolygonRing
    Dim compMap() As Long

    geom.ComponentCount = 0
    geom.OpenPathCount = 0
    ExtractGeometryFromSelection = False

    If ActiveDocument Is Nothing Then Exit Function
    Set doc = ActiveDocument
    If doc.Selection.Shapes.Count = 0 Then Exit Function

    oldUnit = doc.Unit
    doc.Unit = cdrMillimeter
    doc.ReferencePoint = cdrCenter

    closedCount = 0
    openCount = 0
    ReDim closedRings(0 To 0)
    ReDim openPaths(0 To 0)

    For Each shp In doc.Selection.Shapes
        CollectShapeCurves shp, toleranceMm, closedRings, closedCount, openPaths, openCount
    Next shp

    If openCount > 0 Then
        ReDim Preserve openPaths(0 To openCount - 1)
        geom.OpenPaths = openPaths
        geom.OpenPathCount = openCount
    End If

    If closedCount > 0 Then
        ReDim Preserve closedRings(0 To closedCount - 1)
        ' Sort closed rings from largest area to smallest so outer rings precede holes.
        For i = 0 To closedCount - 2
            For j = i + 1 To closedCount - 1
                If closedRings(j).Area > closedRings(i).Area Then
                    tmpRing = closedRings(i)
                    closedRings(i) = closedRings(j)
                    closedRings(j) = tmpRing
                End If
            Next j
        Next i

        ReDim geom.Components(0 To closedCount - 1)
        ReDim compMap(0 To closedCount - 1)
        For i = 0 To closedCount - 1
            compMap(i) = -1
            depth = 0
            parentIdx = -1
            For j = i - 1 To 0 Step -1
                If PointInRing(closedRings(i).Pts(0).x, closedRings(i).Pts(0).y, closedRings(j).Pts, closedRings(j).Count) Then
                    depth = depth + 1
                    If parentIdx = -1 Then parentIdx = j
                End If
            Next j

            If (depth Mod 2) = 0 Then
                geom.Components(geom.ComponentCount).Outer = closedRings(i)
                geom.Components(geom.ComponentCount).HoleCount = 0
                ReDim geom.Components(geom.ComponentCount).Holes(0 To 0)
                compMap(i) = geom.ComponentCount
                geom.ComponentCount = geom.ComponentCount + 1
            ElseIf parentIdx >= 0 And compMap(parentIdx) >= 0 Then
                Dim targetComp As Long, hCount As Long
                targetComp = compMap(parentIdx)
                hCount = geom.Components(targetComp).HoleCount
                ReDim Preserve geom.Components(targetComp).Holes(0 To hCount)
                geom.Components(targetComp).Holes(hCount) = closedRings(i)
                geom.Components(targetComp).HoleCount = hCount + 1
            End If
        Next i

        If geom.ComponentCount > 0 Then
            ReDim Preserve geom.Components(0 To geom.ComponentCount - 1)
        End If
    End If

    doc.Unit = oldUnit
    ExtractGeometryFromSelection = (geom.ComponentCount > 0 Or geom.OpenPathCount > 0)
End Function
