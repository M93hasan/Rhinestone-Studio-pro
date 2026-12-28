Attribute VB_Name = "modLayoutEngine"
Option Explicit

Private mRngState As Double

Private Sub SeedRng(ByVal seedVal As Long)
    Dim s As Double
    s = CDbl(Abs(seedVal))
    If s < 1# Then s = 1#
    mRngState = s - Int(s / 2147483647#) * 2147483647#
    If mRngState < 1# Then mRngState = 1#
End Sub

Private Function NextRng() As Double
    Dim p As Double
    p = 16807# * mRngState
    mRngState = p - Int(p / 2147483647#) * 2147483647#
    NextRng = (mRngState - 1#) / 2147483646#
End Function

Private Sub AppendStone(ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal x As Double, ByVal y As Double, ByRef spec As StoneSizeSpec, ByVal sizeIndex As Long)
    If stoneCount >= cap Then
        cap = cap * 2
        ReDim Preserve stones(0 To cap - 1)
    End If
    stones(stoneCount).x = x
    stones(stoneCount).y = y
    stones(stoneCount).SizeIndex = sizeIndex
    stones(stoneCount).SizeId = spec.Id
    stones(stoneCount).SsCode = spec.SsCode
    stones(stoneCount).StoneDiameter = spec.StoneDiameter
    stones(stoneCount).HoleDiameter = spec.HoleDiameter
    stones(stoneCount).ColorR = spec.ColorR
    stones(stoneCount).ColorG = spec.ColorG
    stones(stoneCount).ColorB = spec.ColorB
    SpatialIndexAdd idx, stoneCount, x, y
    stoneCount = stoneCount + 1
End Sub

Private Function OverlapsSpatial(ByVal x As Double, ByVal y As Double, ByVal radius As Double, ByVal gapMm As Double, ByVal gapBasis As String, ByRef stones() As PlacedStone, ByRef idx As SpatialIndex, Optional ByVal extraGap As Double = 0#) As Boolean
    Dim cx As Long, cy As Long, dx As Long, dy As Long
    Dim nx As Long, ny As Long, node As Long
    Dim minDist As Double, otherDiam As Double

    cx = Int((x - idx.MinX) / idx.CellSize)
    cy = Int((y - idx.MinY) / idx.CellSize)
    For dy = -1 To 1
        ny = cy + dy
        If ny >= 0 And ny < idx.Rows Then
            For dx = -1 To 1
                nx = cx + dx
                If nx >= 0 And nx < idx.Cols Then
                    node = idx.Heads(ny * idx.Cols + nx)
                    Do While node >= 0
                        otherDiam = StoneDiameterForBasis(stones(node), gapBasis)
                        minDist = radius + otherDiam * 0.5 + gapMm + extraGap
                        If Distance2D(x, y, stones(node).x, stones(node).y) + 1E-9 < minDist Then
                            OverlapsSpatial = True
                            Exit Function
                        End If
                        node = idx.NextIdx(node)
                    Loop
                End If
            Next dx
        End If
    Next dy
    OverlapsSpatial = False
End Function

Private Function OverlapsSpatialWithMeta(ByVal x As Double, ByVal y As Double, ByVal radius As Double, ByVal candExtra As Double, ByRef stoneExtras() As Double, ByVal gapMm As Double, ByVal gapBasis As String, ByRef stones() As PlacedStone, ByRef idx As SpatialIndex) As Boolean
    Dim cx As Long, cy As Long, dx As Long, dy As Long
    Dim nx As Long, ny As Long, node As Long
    Dim minDist As Double, otherDiam As Double, avgExtra As Double

    cx = Int((x - idx.MinX) / idx.CellSize)
    cy = Int((y - idx.MinY) / idx.CellSize)
    For dy = -1 To 1
        ny = cy + dy
        If ny >= 0 And ny < idx.Rows Then
            For dx = -1 To 1
                nx = cx + dx
                If nx >= 0 And nx < idx.Cols Then
                    node = idx.Heads(ny * idx.Cols + nx)
                    Do While node >= 0
                        otherDiam = StoneDiameterForBasis(stones(node), gapBasis)
                        avgExtra = (candExtra + stoneExtras(node)) * 0.5
                        minDist = radius + otherDiam * 0.5 + gapMm + avgExtra
                        If Distance2D(x, y, stones(node).x, stones(node).y) + 1E-9 < minDist Then
                            OverlapsSpatialWithMeta = True
                            Exit Function
                        End If
                        node = idx.NextIdx(node)
                    Loop
                End If
            Next dx
        End If
    Next dy
    OverlapsSpatialWithMeta = False
End Function

Private Sub SortSizesDesc(ByRef sizes() As StoneSizeSpec, ByRef origIndices() As Long, ByVal gapBasis As String)
    Dim i As Long, j As Long
    Dim tmpSpec As StoneSizeSpec, tmpIdx As Long
    For i = LBound(sizes) To UBound(sizes) - 1
        For j = i + 1 To UBound(sizes)
            If DiameterForBasis(sizes(j), gapBasis) > DiameterForBasis(sizes(i), gapBasis) Then
                tmpSpec = sizes(i): sizes(i) = sizes(j): sizes(j) = tmpSpec
                tmpIdx = origIndices(i): origIndices(i) = origIndices(j): origIndices(j) = tmpIdx
            End If
        Next j
    Next i
End Sub

Private Function IsValidInComponent(ByVal x As Double, ByVal y As Double, ByVal radius As Double, ByVal edgeGap As Double, ByRef comp As ShapeComponent, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double) As Boolean
    Dim req As Double
    req = radius + edgeGap
    If x < minX + req - 1E-9 Or x > maxX - req + 1E-9 Or y < minY + req - 1E-9 Or y > maxY - req + 1E-9 Then
        IsValidInComponent = False
        Exit Function
    End If
    If Not PointInComponent(x, y, comp) Then
        IsValidInComponent = False
        Exit Function
    End If
    IsValidInComponent = (MinBoundaryDistanceComponent(x, y, comp) + 1E-9 >= req)
End Function

Private Function TryPlaceNaturalPoint(ByVal x As Double, ByVal y As Double, ByRef spec As StoneSizeSpec, ByVal origIdx As Long, ByRef comp As ShapeComponent, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double, ByRef settings As LayoutSettings, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex) As Boolean
    Dim radius As Double
    radius = DiameterForBasis(spec, settings.GapBasis) * 0.5
    If Not IsValidInComponent(x, y, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
        TryPlaceNaturalPoint = False
        Exit Function
    End If
    If OverlapsSpatial(x, y, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
        TryPlaceNaturalPoint = False
        Exit Function
    End If
    AppendStone stones, stoneCount, cap, idx, x, y, spec, origIdx
    TryPlaceNaturalPoint = True
End Function

Private Sub RunNaturalMixedOnComponent(ByRef comp As ShapeComponent, ByRef sortedSizes() As StoneSizeSpec, ByRef origIndices() As Long, ByRef settings As LayoutSettings, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double)
    Dim stepMm As Double, halfStep As Double
    Dim nx As Long, ny As Long, ix As Long, iy As Long, nCand As Long
    Dim candX() As Double, candY() As Double
    Dim j As Long, tx As Double, ty As Double
    Dim sIdx As Long, i As Long, g As Long
    Dim dxOff As Double, dyOff As Double, px As Double, py As Double
    Dim radius As Double, req As Double, maxDiam As Double
    Dim stoneStart As Long, k As Long
    Dim ra As Double, rb As Double, r1 As Double, r2 As Double, d As Double
    Dim ex As Double, ey As Double, proj As Double, h2 As Double, h As Double, mx As Double, my As Double
    Dim ring As PolygonRing, prevPt As Point2D, currPt As Point2D, nextPt As Point2D
    Dim u1x As Double, u1y As Double, l1 As Double, u2x As Double, u2y As Double, l2 As Double
    Dim bx As Double, by As Double, bl As Double, sinT As Double, offLen As Double, holeIdx As Long
    Dim passStoneLimit As Long

    stepMm = MaxDbl(0.5, settings.StepMm)
    nx = Int((maxX - minX) / stepMm) + 1
    ny = Int((maxY - minY) / stepMm) + 1
    Do While CDbl(nx) * CDbl(ny) > 35000#
        stepMm = stepMm * 1.25
        nx = Int((maxX - minX) / stepMm) + 1
        ny = Int((maxY - minY) / stepMm) + 1
    Loop

    nCand = nx * ny
    ReDim candX(0 To nCand - 1)
    ReDim candY(0 To nCand - 1)
    k = 0
    For iy = 0 To ny - 1
        For ix = 0 To nx - 1
            candX(k) = minX + ix * stepMm
            candY(k) = minY + iy * stepMm
            k = k + 1
        Next ix
    Next iy

    SeedRng settings.Seed
    For i = nCand - 1 To 1 Step -1
        j = Int(NextRng() * (i + 1))
        tx = candX(i): candX(i) = candX(j): candX(j) = tx
        ty = candY(i): candY(i) = candY(j): candY(j) = ty
    Next i

    ' Pass 1: randomized grid largest-to-smallest
    For sIdx = LBound(sortedSizes) To UBound(sortedSizes)
        For i = 0 To nCand - 1
            TryPlaceNaturalPoint candX(i), candY(i), sortedSizes(sIdx), origIndices(sIdx), comp, minX, maxX, minY, maxY, settings, stones, stoneCount, cap, idx
        Next i
    Next sIdx

    ' Pass 2: corner bisectors, half-step grids, and stone-stone tangent pockets
    halfStep = stepMm * 0.5
    maxDiam = DiameterForBasis(sortedSizes(LBound(sortedSizes)), settings.GapBasis)

    For sIdx = LBound(sortedSizes) To UBound(sortedSizes)
        radius = DiameterForBasis(sortedSizes(sIdx), settings.GapBasis) * 0.5
        req = radius + settings.EdgeGapMm + 0.0001

        ' Corner bisector tuck
        For holeIdx = -1 To comp.HoleCount - 1
            If holeIdx = -1 Then ring = comp.Outer Else ring = comp.Holes(holeIdx)
            For i = 0 To ring.Count - 1
                prevPt = ring.Pts((i - 1 + ring.Count) Mod ring.Count)
                currPt = ring.Pts(i)
                nextPt = ring.Pts((i + 1) Mod ring.Count)
                u1x = prevPt.x - currPt.x: u1y = prevPt.y - currPt.y: l1 = Sqr(u1x * u1x + u1y * u1y)
                u2x = nextPt.x - currPt.x: u2y = nextPt.y - currPt.y: l2 = Sqr(u2x * u2x + u2y * u2y)
                If l1 > 1E-6 And l2 > 1E-6 Then
                    bx = u1x / l1 + u2x / l2
                    by = u1y / l1 + u2y / l2
                    bl = Sqr(bx * bx + by * by)
                    If bl > 1E-6 Then
                        sinT = Abs((u1x / l1) * (by / bl) - (u1y / l1) * (bx / bl))
                        If sinT > 0.05 Then
                            offLen = req / sinT
                            TryPlaceNaturalPoint currPt.x + (bx / bl) * offLen, currPt.y + (by / bl) * offLen, sortedSizes(sIdx), origIndices(sIdx), comp, minX, maxX, minY, maxY, settings, stones, stoneCount, cap, idx
                        End If
                    End If
                End If
            Next i
        Next holeIdx

        ' Half-step shifted grids
        For g = 0 To 2
            If g = 0 Then
                dxOff = halfStep: dyOff = halfStep
            ElseIf g = 1 Then
                dxOff = halfStep: dyOff = 0#
            Else
                dxOff = 0#: dyOff = halfStep
            End If
            For i = 0 To nCand - 1
                TryPlaceNaturalPoint candX(i) + dxOff, candY(i) + dyOff, sortedSizes(sIdx), origIndices(sIdx), comp, minX, maxX, minY, maxY, settings, stones, stoneCount, cap, idx
            Next i
        Next g

        ' Stone-stone tangent pockets
        passStoneLimit = stoneCount + 6000
        i = 0
        Do While i < stoneCount And stoneCount < passStoneLimit
            ra = StoneDiameterForBasis(stones(i), settings.GapBasis) * 0.5
            r1 = ra + radius + settings.GapMm + 0.0001
            For k = i + 1 To stoneCount - 1
                If Distance2D(stones(i).x, stones(i).y, stones(k).x, stones(k).y) <= maxDiam + settings.GapMm + radius * 2# + 0.1 Then
                    rb = StoneDiameterForBasis(stones(k), settings.GapBasis) * 0.5
                    r2 = rb + radius + settings.GapMm + 0.0001
                    d = Distance2D(stones(i).x, stones(i).y, stones(k).x, stones(k).y)
                    If d > 1E-6 And d < r1 + r2 And d > Abs(r1 - r2) Then
                        ex = (stones(k).x - stones(i).x) / d
                        ey = (stones(k).y - stones(i).y) / d
                        proj = (r1 * r1 - r2 * r2 + d * d) / (2# * d)
                        h2 = r1 * r1 - proj * proj
                        If h2 >= 0# Then
                            h = Sqr(h2)
                            mx = stones(i).x + proj * ex
                            my = stones(i).y + proj * ey
                            TryPlaceNaturalPoint mx - h * ey, my + h * ex, sortedSizes(sIdx), origIndices(sIdx), comp, minX, maxX, minY, maxY, settings, stones, stoneCount, cap, idx
                            TryPlaceNaturalPoint mx + h * ey, my - h * ex, sortedSizes(sIdx), origIndices(sIdx), comp, minX, maxX, minY, maxY, settings, stones, stoneCount, cap, idx
                        End If
                    End If
                End If
            Next k
            i = i + 1
        Loop
    Next sIdx
End Sub

Private Sub RunGridOrDiagonalOnComponent(ByRef comp As ShapeComponent, ByRef spec As StoneSizeSpec, ByVal origIdx As Long, ByRef settings As LayoutSettings, ByVal pattern As String, ByVal angleDeg As Double, ByVal rowGapMm As Double, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double)
    Dim diam As Double, radius As Double
    Dim colPitch As Double, rowPitch As Double
    Dim rad As Double, ux As Double, uy As Double, vx As Double, vy As Double
    Dim cx As Double, cy As Double, halfDiag As Double
    Dim uPhase As Double, vPhase As Double, phaseIdx As Long
    Dim bestX() As Double, bestY() As Double, bestCount As Long
    Dim curX() As Double, curY() As Double, curCount As Long, curCap As Long
    Dim startRow As Long, endRow As Long, startCol As Long, endCol As Long
    Dim r As Long, c As Long, vDist As Double, uDist As Double, shift As Double
    Dim px As Double, py As Double, i As Long

    diam = DiameterForBasis(spec, settings.GapBasis)
    radius = diam * 0.5
    colPitch = diam + settings.GapMm
    If pattern = "honeycomb" Then
        rowPitch = colPitch * (Sqr(3#) * 0.5)
    ElseIf pattern = "diagonal" Then
        rowPitch = diam + MaxDbl(settings.GapMm, rowGapMm)
    Else
        rowPitch = colPitch
    End If

    rad = angleDeg * (PI_VAL / 180#)
    ux = Cos(rad): uy = Sin(rad)
    vx = -Sin(rad): vy = Cos(rad)
    cx = (minX + maxX) * 0.5
    cy = (minY + maxY) * 0.5
    halfDiag = Distance2D(minX, minY, maxX, maxY) * 0.5 + MaxDbl(colPitch, rowPitch)

    startRow = -Int(halfDiag / rowPitch) - 1
    endRow = Int(halfDiag / rowPitch) + 1
    startCol = -Int(halfDiag / colPitch) - 1
    endCol = Int(halfDiag / colPitch) + 1
    If CDbl(endRow - startRow + 1) * CDbl(endCol - startCol + 1) > 120000# Then Exit Sub

    bestCount = 0
    ReDim bestX(0 To 0): ReDim bestY(0 To 0)

    For phaseIdx = 0 To 3
        uPhase = IIf((phaseIdx Mod 2) = 1, colPitch * 0.5, 0#)
        vPhase = IIf(phaseIdx >= 2, rowPitch * 0.5, 0#)
        curCap = 256: curCount = 0
        ReDim curX(0 To curCap - 1): ReDim curY(0 To curCap - 1)

        For r = startRow To endRow
            vDist = vPhase + CDbl(r) * rowPitch
            shift = 0#
            If pattern = "honeycomb" And (Abs(r) Mod 2) = 1 Then shift = colPitch * 0.5
            For c = startCol To endCol
                uDist = uPhase + shift + CDbl(c) * colPitch
                px = cx + uDist * ux + vDist * vx
                py = cy + uDist * uy + vDist * vy
                If IsValidInComponent(px, py, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                    If Not OverlapsSpatial(px, py, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                        If curCount >= curCap Then
                            curCap = curCap * 2
                            ReDim Preserve curX(0 To curCap - 1)
                            ReDim Preserve curY(0 To curCap - 1)
                        End If
                        curX(curCount) = px: curY(curCount) = py
                        curCount = curCount + 1
                    End If
                End If
            Next c
        Next r

        If curCount > bestCount Then
            bestCount = curCount
            If bestCount > 0 Then
                ReDim Preserve curX(0 To bestCount - 1)
                ReDim Preserve curY(0 To bestCount - 1)
                bestX = curX: bestY = curY
            End If
        End If
    Next phaseIdx

    For i = 0 To bestCount - 1
        AppendStone stones, stoneCount, cap, idx, bestX(i), bestY(i), spec, origIdx
    Next i
End Sub

Private Sub SamplePolylineStones(ByRef pts() As Point2D, ByVal count As Long, ByVal isClosed As Boolean, ByRef spec As StoneSizeSpec, ByVal origIdx As Long, ByVal gapMm As Double, ByVal gapBasis As String, ByVal checkComponent As Boolean, ByRef comp As ShapeComponent, ByVal checkEdgeGap As Double, ByVal minCenterlineDist As Double, ByRef srcRing As PolygonRing, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex)
    Dim segStart() As Double, segLen() As Double, segCount As Long
    Dim totalLen As Double, i As Long, nextIdx As Long
    Dim diam As Double, radius As Double, minDist As Double
    Dim nSteps As Long, spacing As Double, pos As Double
    Dim probeStep As Double, probes As Long
    Dim px As Double, py As Double

    If (isClosed And count < 3) Or (Not isClosed And count < 2) Then Exit Sub
    segCount = IIf(isClosed, count, count - 1)
    ReDim segStart(0 To segCount - 1)
    ReDim segLen(0 To segCount - 1)
    totalLen = 0#
    For i = 0 To segCount - 1
        nextIdx = (i + 1) Mod count
        segStart(i) = totalLen
        segLen(i) = Distance2D(pts(i).x, pts(i).y, pts(nextIdx).x, pts(nextIdx).y)
        totalLen = totalLen + segLen(i)
    Next i
    If totalLen < 1E-6 Then Exit Sub

    diam = DiameterForBasis(spec, gapBasis)
    radius = diam * 0.5
    minDist = diam + gapMm
    If isClosed Then
        nSteps = Int((totalLen + 1E-9) / minDist)
    Else
        nSteps = Int((totalLen + 1E-9) / minDist) + 1
    End If
    If nSteps > 20000 Then Exit Sub

    If nSteps <= 0 Then
        EvaluatePosAndPlace 0#, totalLen, pts, count, isClosed, segStart, segLen, segCount, spec, origIdx, gapMm, gapBasis, checkComponent, comp, checkEdgeGap, minCenterlineDist, srcRing, stones, stoneCount, cap, idx
        Exit Sub
    End If

    If isClosed Then spacing = totalLen / CDbl(nSteps) Else spacing = minDist
    For i = 0 To nSteps - 1
        pos = CDbl(i) * spacing
        If Not isClosed And pos > totalLen Then pos = totalLen
        EvaluatePosAndPlace pos, totalLen, pts, count, isClosed, segStart, segLen, segCount, spec, origIdx, gapMm, gapBasis, checkComponent, comp, checkEdgeGap, minCenterlineDist, srcRing, stones, stoneCount, cap, idx
    Next i

    probeStep = MaxDbl(0.15, spacing * 0.25)
    probes = Int(totalLen / probeStep)
    For i = 1 To probes
        If (i Mod 4) <> 0 Then
            pos = CDbl(i) * probeStep
            If isClosed And pos >= totalLen - 1E-9 Then Exit For
            If Not isClosed And pos > totalLen + 1E-9 Then Exit For
            EvaluatePosAndPlace pos, totalLen, pts, count, isClosed, segStart, segLen, segCount, spec, origIdx, gapMm, gapBasis, checkComponent, comp, checkEdgeGap, minCenterlineDist, srcRing, stones, stoneCount, cap, idx
        End If
    Next i
End Sub

Private Sub EvaluatePosAndPlace(ByVal pos As Double, ByVal totalLen As Double, ByRef pts() As Point2D, ByVal count As Long, ByVal isClosed As Boolean, ByRef segStart() As Double, ByRef segLen() As Double, ByVal segCount As Long, ByRef spec As StoneSizeSpec, ByVal origIdx As Long, ByVal gapMm As Double, ByVal gapBasis As String, ByVal checkComponent As Boolean, ByRef comp As ShapeComponent, ByVal checkEdgeGap As Double, ByVal minCenterlineDist As Double, ByRef srcRing As PolygonRing, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex)
    Dim wrapped As Double, i As Long, segIdx As Long, nextIdx As Long
    Dim t As Double, px As Double, py As Double, radius As Double
    Dim req As Double

    If isClosed Then
        wrapped = pos - Int(pos / totalLen) * totalLen
    Else
        wrapped = ClampDbl(pos, 0#, totalLen)
    End If
    segIdx = segCount - 1
    For i = 0 To segCount - 1
        If wrapped <= segStart(i) + segLen(i) + 1E-9 Then
            segIdx = i
            Exit For
        End If
    Next i
    If segLen(segIdx) > 1E-9 Then
        t = ClampDbl((wrapped - segStart(segIdx)) / segLen(segIdx), 0#, 1#)
    Else
        t = 0#
    End If
    nextIdx = (segIdx + 1) Mod count
    px = pts(segIdx).x + (pts(nextIdx).x - pts(segIdx).x) * t
    py = pts(segIdx).y + (pts(nextIdx).y - pts(segIdx).y) * t

    radius = DiameterForBasis(spec, gapBasis) * 0.5
    If checkComponent Then
        req = radius + checkEdgeGap
        If Not PointInComponent(px, py, comp) Then Exit Sub
        If MinBoundaryDistanceComponent(px, py, comp) + 1E-9 < req Then Exit Sub
    End If
    If minCenterlineDist > 0# And srcRing.Count > 1 Then
        If EdgeDistanceRing(px, py, srcRing.Pts, srcRing.Count, srcRing.Closed) + 1E-5 < minCenterlineDist Then Exit Sub
    End If
    If OverlapsSpatial(px, py, radius, gapMm, gapBasis, stones, idx) Then Exit Sub
    AppendStone stones, stoneCount, cap, idx, px, py, spec, origIdx
End Sub

Private Function ProgressAtPoint(ByVal px As Double, ByVal py As Double, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double, ByVal dirName As String) As Double
    Dim w As Double, h As Double, t As Double
    w = MaxDbl(1E-6, maxX - minX)
    h = MaxDbl(1E-6, maxY - minY)
    If dirName = "left" Then
        t = (maxX - px) / w
    ElseIf dirName = "down" Then
        t = (py - minY) / h
    ElseIf dirName = "up" Then
        t = (maxY - py) / h
    Else
        t = (px - minX) / w
    End If
    ProgressAtPoint = ClampDbl(t, 0#, 1#)
End Function

Public Sub CalculateLayout(ByRef geom As ExtractedGeometry, ByRef selectedSizes() As StoneSizeSpec, ByRef origIndices() As Long, ByRef settings As LayoutSettings, ByRef outStones() As PlacedStone, ByRef outReport As LayoutReport)
    Dim sortedSizes() As StoneSizeSpec, sortedOrig() As Long
    Dim i As Long, c As Long, h As Long, k As Long, sIdx As Long
    Dim gMinX As Double, gMaxX As Double, gMinY As Double, gMaxY As Double
    Dim cMinX As Double, cMaxX As Double, cMinY As Double, cMaxY As Double
    Dim maxDiam As Double, avgDiam As Double, minDiam As Double, cellSize As Double
    Dim stones() As PlacedStone, stoneCount As Long, cap As Long
    Dim idx As SpatialIndex
    Dim singleSpec As StoneSizeSpec, singleOrig As Long
    Dim borderSpec As StoneSizeSpec, borderOrig As Long, fillSpec As StoneSizeSpec, fillOrig As Long
    Dim dummyComp As ShapeComponent, dummyRing As PolygonRing
    Dim offRing As PolygonRing
    Dim isLineMode As Boolean

    outReport.TotalStones = 0
    outReport.StoneViolations = 0
    outReport.HoleViolations = 0
    outReport.StoneBoundaryViolations = 0
    outReport.HoleBoundaryViolations = 0
    outReport.WarningText = ""

    k = UBound(selectedSizes) - LBound(selectedSizes) + 1
    If k <= 0 Then
        ReDim outStones(0 To 0)
        outReport.WarningText = Tr("En az bir ta{s} boyu se{c}in.")
        Exit Sub
    End If

    ReDim sortedSizes(0 To k - 1)
    ReDim sortedOrig(0 To k - 1)
    avgDiam = 0#
    For i = 0 To k - 1
        sortedSizes(i) = selectedSizes(LBound(selectedSizes) + i)
        sortedOrig(i) = origIndices(LBound(origIndices) + i)
        avgDiam = avgDiam + DiameterForBasis(sortedSizes(i), settings.GapBasis)
    Next i
    avgDiam = avgDiam / CDbl(k)
    SortSizesDesc sortedSizes, sortedOrig, settings.GapBasis
    maxDiam = DiameterForBasis(sortedSizes(0), settings.GapBasis)
    minDiam = DiameterForBasis(sortedSizes(k - 1), settings.GapBasis)

    singleSpec = selectedSizes(LBound(selectedSizes))
    singleOrig = origIndices(LBound(origIndices))
    For i = LBound(selectedSizes) To UBound(selectedSizes)
        If origIndices(i) = settings.SingleSizeIndex Then
            singleSpec = selectedSizes(i): singleOrig = origIndices(i)
        End If
    Next i

    isLineMode = (settings.LayoutMode = "line" Or settings.LayoutMode = "double-line")
    outReport.HasBoundaryCheck = Not isLineMode

    If Not isLineMode And geom.ComponentCount = 0 Then
        ReDim outStones(0 To 0)
        outReport.WarningText = Tr("A{c}{i}k {c}izgiler i{c}in {C}izgi Takibi veya {C}ift {C}izgi Takibi se{c}in.")
        Exit Sub
    End If

    GeometryBounds geom, gMinX, gMaxX, gMinY, gMaxY
    cellSize = maxDiam + settings.GapMm + MaxDbl(settings.RowGapMm, settings.RingGapMm) + 8#
    cap = 512
    ReDim stones(0 To cap - 1)
    stoneCount = 0
    InitSpatialIndex idx, gMinX - 20#, gMaxX + 20#, gMinY - 20#, gMaxY + 20#, cellSize, cap

    If settings.LayoutMode = "line" Then
        For c = 0 To geom.ComponentCount - 1
            SamplePolylineStones geom.Components(c).Outer.Pts, geom.Components(c).Outer.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, 0#, dummyRing, stones, stoneCount, cap, idx
            For h = 0 To geom.Components(c).HoleCount - 1
                SamplePolylineStones geom.Components(c).Holes(h).Pts, geom.Components(c).Holes(h).Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, 0#, dummyRing, stones, stoneCount, cap, idx
            Next h
        Next c
        For i = 0 To geom.OpenPathCount - 1
            SamplePolylineStones geom.OpenPaths(i).Pts, geom.OpenPaths(i).Count, False, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, 0#, dummyRing, stones, stoneCount, cap, idx
        Next i

    ElseIf settings.LayoutMode = "double-line" Then
        Dim centerOff As Double
        centerOff = DiameterForBasis(singleSpec, settings.GapBasis) * 0.5 + settings.LineOffsetMm
        For c = 0 To geom.ComponentCount - 1
            If settings.DoubleLineSide = "left" Or settings.DoubleLineSide = "both" Then
                BuildOffsetRing geom.Components(c).Outer, centerOff, True, offRing
                SamplePolylineStones offRing.Pts, offRing.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, centerOff, geom.Components(c).Outer, stones, stoneCount, cap, idx
            End If
            If settings.DoubleLineSide = "right" Or settings.DoubleLineSide = "both" Then
                BuildOffsetRing geom.Components(c).Outer, centerOff, False, offRing
                SamplePolylineStones offRing.Pts, offRing.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, centerOff, geom.Components(c).Outer, stones, stoneCount, cap, idx
            End If
            For h = 0 To geom.Components(c).HoleCount - 1
                If settings.DoubleLineSide = "left" Or settings.DoubleLineSide = "both" Then
                    BuildOffsetRing geom.Components(c).Holes(h), centerOff, True, offRing
                    SamplePolylineStones offRing.Pts, offRing.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, centerOff, geom.Components(c).Holes(h), stones, stoneCount, cap, idx
                End If
                If settings.DoubleLineSide = "right" Or settings.DoubleLineSide = "both" Then
                    BuildOffsetRing geom.Components(c).Holes(h), centerOff, False, offRing
                    SamplePolylineStones offRing.Pts, offRing.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, centerOff, geom.Components(c).Holes(h), stones, stoneCount, cap, idx
                End If
            Next h
        Next c
        For i = 0 To geom.OpenPathCount - 1
            If settings.DoubleLineSide = "left" Or settings.DoubleLineSide = "both" Then
                BuildOpenOffsetPolyline geom.OpenPaths(i), centerOff, 1, offRing
                SamplePolylineStones offRing.Pts, offRing.Count, False, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, centerOff, geom.OpenPaths(i), stones, stoneCount, cap, idx
            End If
            If settings.DoubleLineSide = "right" Or settings.DoubleLineSide = "both" Then
                BuildOpenOffsetPolyline geom.OpenPaths(i), centerOff, -1, offRing
                SamplePolylineStones offRing.Pts, offRing.Count, False, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, False, dummyComp, 0#, centerOff, geom.OpenPaths(i), stones, stoneCount, cap, idx
            End If
        Next i

    Else
        For c = 0 To geom.ComponentCount - 1
            ComponentBounds geom.Components(c), cMinX, cMaxX, cMinY, cMaxY

            If settings.LayoutMode = "contour" Then
                Dim cOff As Double
                cOff = DiameterForBasis(singleSpec, settings.GapBasis) * 0.5 + settings.EdgeGapMm + 0.0001
                BuildOffsetRing geom.Components(c).Outer, cOff, True, offRing
                SamplePolylineStones offRing.Pts, offRing.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, True, geom.Components(c), settings.EdgeGapMm, 0#, dummyRing, stones, stoneCount, cap, idx
                For h = 0 To geom.Components(c).HoleCount - 1
                    BuildOffsetRing geom.Components(c).Holes(h), cOff, False, offRing
                    SamplePolylineStones offRing.Pts, offRing.Count, True, singleSpec, singleOrig, settings.GapMm, settings.GapBasis, True, geom.Components(c), settings.EdgeGapMm, 0#, dummyRing, stones, stoneCount, cap, idx
                Next h

            ElseIf settings.LayoutMode = "grid" Then
                RunGridOrDiagonalOnComponent geom.Components(c), singleSpec, singleOrig, settings, "grid", 0#, 0#, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY

            ElseIf settings.LayoutMode = "honeycomb" Then
                RunGridOrDiagonalOnComponent geom.Components(c), singleSpec, singleOrig, settings, "honeycomb", 0#, 0#, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY

            ElseIf settings.LayoutMode = "diagonal-rows" Then
                RunGridOrDiagonalOnComponent geom.Components(c), singleSpec, singleOrig, settings, "diagonal", settings.DiagonalAngleDeg, settings.RowGapMm, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY

            ElseIf settings.LayoutMode = "border-fill" Then
                borderSpec = sortedSizes(0): borderOrig = sortedOrig(0)
                fillSpec = sortedSizes(k - 1): fillOrig = sortedOrig(k - 1)
                For i = LBound(selectedSizes) To UBound(selectedSizes)
                    If origIndices(i) = settings.BorderSizeIndex Then borderSpec = selectedSizes(i): borderOrig = origIndices(i)
                    If origIndices(i) = settings.FillSizeIndex Then fillSpec = selectedSizes(i): fillOrig = origIndices(i)
                Next i
                Dim bOff As Double
                bOff = DiameterForBasis(borderSpec, settings.GapBasis) * 0.5 + settings.EdgeGapMm + 0.0001
                BuildOffsetRing geom.Components(c).Outer, bOff, True, offRing
                SamplePolylineStones offRing.Pts, offRing.Count, True, borderSpec, borderOrig, settings.GapMm, settings.GapBasis, True, geom.Components(c), settings.EdgeGapMm, 0#, dummyRing, stones, stoneCount, cap, idx
                For h = 0 To geom.Components(c).HoleCount - 1
                    BuildOffsetRing geom.Components(c).Holes(h), bOff, False, offRing
                    SamplePolylineStones offRing.Pts, offRing.Count, True, borderSpec, borderOrig, settings.GapMm, settings.GapBasis, True, geom.Components(c), settings.EdgeGapMm, 0#, dummyRing, stones, stoneCount, cap, idx
                Next h
                If settings.BorderFillType = "grid" Then
                    RunGridOrDiagonalOnComponent geom.Components(c), fillSpec, fillOrig, settings, "grid", 0#, 0#, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY
                ElseIf settings.BorderFillType = "honeycomb" Then
                    RunGridOrDiagonalOnComponent geom.Components(c), fillSpec, fillOrig, settings, "honeycomb", 0#, 0#, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY
                Else
                    RunNaturalMixedOnComponent geom.Components(c), sortedSizes, sortedOrig, settings, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY
                End If

            ElseIf settings.LayoutMode = "natural-sparse" Or settings.LayoutMode = "free-mix" Then
                RunSparseOrFreeMix geom.Components(c), sortedSizes, sortedOrig, settings, avgDiam, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY

            ElseIf settings.LayoutMode = "density-gradient" Then
                RunDensityGradient geom.Components(c), sortedSizes, sortedOrig, settings, avgDiam, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY

            ElseIf settings.LayoutMode = "size-gradient" Then
                If k < 2 Then outReport.WarningText = Tr("Boy ge{c}i{s}i i{c}in 2 veya daha fazla ta{s} boyu se{c}in.")
                RunSizeGradient geom.Components(c), sortedSizes, sortedOrig, settings, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY

            ElseIf settings.LayoutMode = "circular" Or settings.LayoutMode = "spiral" Or settings.LayoutMode = "radial-outward" Then
                RunCenterPattern geom.Components(c), singleSpec, singleOrig, sortedSizes, sortedOrig, settings, avgDiam, minDiam, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY, outReport.WarningText

            Else
                RunNaturalMixedOnComponent geom.Components(c), sortedSizes, sortedOrig, settings, stones, stoneCount, cap, idx, cMinX, cMaxX, cMinY, cMaxY
            End If
        Next c
    End If

    Dim maxOrigIdx As Long
    maxOrigIdx = 0
    For i = LBound(origIndices) To UBound(origIndices)
        If origIndices(i) > maxOrigIdx Then maxOrigIdx = origIndices(i)
    Next i
    ReDim outReport.CountsBySize(0 To maxOrigIdx)

    If stoneCount > 0 Then
        ReDim Preserve stones(0 To stoneCount - 1)
    Else
        ReDim stones(0 To 0)
        If outReport.WarningText = "" Then
            outReport.WarningText = Tr("Mevcut ta{s} boyu, bo{s}luk ve kenar pay{i} ayarlar{i}yla alana ta{s} s{i}{g}mad{i}.")
        End If
    End If
    outStones = stones
    outReport.TotalStones = stoneCount
    EvaluateReport geom, stones, stoneCount, settings, outReport
End Sub

Private Sub RunSparseOrFreeMix(ByRef comp As ShapeComponent, ByRef sortedSizes() As StoneSizeSpec, ByRef origIndices() As Long, ByRef settings As LayoutSettings, ByVal avgDiam As Double, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double)
    Dim stepMm As Double, jitter As Double, extraGap As Double, tPct As Double
    Dim nx As Long, ny As Long, ix As Long, iy As Long, nCand As Long, k As Long, i As Long, j As Long
    Dim candX() As Double, candY() As Double, tx As Double, ty As Double
    Dim startIdx As Long, off As Long, sIdx As Long, radius As Double, passes As Long, pIdx As Long

    stepMm = MaxDbl(0.6, settings.StepMm * 0.75)
    tPct = (100# - ClampDbl(settings.DensityPct, 10#, 100#)) / 90#
    If settings.LayoutMode = "natural-sparse" Then
        extraGap = 0.35 + tPct * MaxDbl(2.6, avgDiam * 1.9)
    Else
        extraGap = tPct * MaxDbl(2.2, avgDiam * 1.6)
    End If

    SeedRng settings.Seed + IIf(settings.LayoutMode = "free-mix", 31, 17)
    passes = IIf(settings.LayoutMode = "free-mix" And settings.DensityPct >= 70# And (UBound(sortedSizes) > 0), 2, 1)

    For pIdx = 1 To passes
        If pIdx = 2 Then stepMm = MaxDbl(0.6, stepMm * 0.7)
        jitter = stepMm * 0.42
        nx = Int((maxX - minX) / stepMm) + 1
        ny = Int((maxY - minY) / stepMm) + 1
        Do While CDbl(nx) * CDbl(ny) > 30000#
            stepMm = stepMm * 1.25
            nx = Int((maxX - minX) / stepMm) + 1
            ny = Int((maxY - minY) / stepMm) + 1
        Loop
        nCand = nx * ny
        ReDim candX(0 To nCand - 1): ReDim candY(0 To nCand - 1)
        k = 0
        For iy = 0 To ny - 1
            For ix = 0 To nx - 1
                candX(k) = minX + ix * stepMm + (NextRng() - 0.5) * 2# * jitter
                candY(k) = minY + iy * stepMm + (NextRng() - 0.5) * 2# * jitter
                k = k + 1
            Next ix
        Next iy
        For i = nCand - 1 To 1 Step -1
            j = Int(NextRng() * (i + 1))
            tx = candX(i): candX(i) = candX(j): candX(j) = tx
            ty = candY(i): candY(i) = candY(j): candY(j) = ty
        Next i

        k = UBound(sortedSizes) - LBound(sortedSizes) + 1
        For i = 0 To nCand - 1
            startIdx = Int(NextRng() * k)
            For off = 0 To k - 1
                sIdx = (startIdx + off) Mod k
                radius = DiameterForBasis(sortedSizes(sIdx), settings.GapBasis) * 0.5
                If IsValidInComponent(candX(i), candY(i), radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                    If Not OverlapsSpatial(candX(i), candY(i), radius, settings.GapMm, settings.GapBasis, stones, idx, extraGap) Then
                        AppendStone stones, stoneCount, cap, idx, candX(i), candY(i), sortedSizes(sIdx), origIndices(sIdx)
                        Exit For
                    End If
                End If
            Next off
        Next i
    Next pIdx
End Sub

Private Sub RunDensityGradient(ByRef comp As ShapeComponent, ByRef sortedSizes() As StoneSizeSpec, ByRef origIndices() As Long, ByRef settings As LayoutSettings, ByVal avgDiam As Double, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double)
    Dim stepMm As Double, maxExtra As Double, jitter As Double
    Dim nx As Long, ny As Long, ix As Long, iy As Long, nCand As Long, k As Long, i As Long, j As Long
    Dim candX() As Double, candY() As Double, candExtra() As Double, candDense() As Double
    Dim stoneExtras() As Double, extCap As Long
    Dim tx As Double, ty As Double, te As Double, td As Double
    Dim t As Double, locD As Double, s0 As Double, s1 As Double
    Dim band As Long, startIdx As Long, off As Long, sIdx As Long, radius As Double

    s0 = ClampDbl(settings.StartDensityPct, 10#, 100#)
    s1 = ClampDbl(settings.EndDensityPct, 10#, 100#)
    maxExtra = MaxDbl(3#, avgDiam * 2.1)
    stepMm = MaxDbl(0.6, settings.StepMm * 0.65)
    jitter = stepMm * 0.35

    nx = Int((maxX - minX) / stepMm) + 1
    ny = Int((maxY - minY) / stepMm) + 1
    Do While CDbl(nx) * CDbl(ny) > 30000#
        stepMm = stepMm * 1.25
        nx = Int((maxX - minX) / stepMm) + 1
        ny = Int((maxY - minY) / stepMm) + 1
    Loop
    nCand = nx * ny
    ReDim candX(0 To nCand - 1): ReDim candY(0 To nCand - 1)
    ReDim candExtra(0 To nCand - 1): ReDim candDense(0 To nCand - 1)
    SeedRng settings.Seed + 11

    k = 0
    For iy = 0 To ny - 1
        For ix = 0 To nx - 1
            candX(k) = minX + ix * stepMm + (NextRng() - 0.5) * 2# * jitter
            candY(k) = minY + iy * stepMm + (NextRng() - 0.5) * 2# * jitter
            t = ProgressAtPoint(candX(k), candY(k), minX, maxX, minY, maxY, settings.GradientDirection)
            locD = s0 + (s1 - s0) * t
            candDense(k) = locD
            candExtra(k) = ((100# - locD) / 90#) * maxExtra
            k = k + 1
        Next ix
    Next iy

    For i = nCand - 1 To 1 Step -1
        j = Int(NextRng() * (i + 1))
        tx = candX(i): candX(i) = candX(j): candX(j) = tx
        ty = candY(i): candY(i) = candY(j): candY(j) = ty
        te = candExtra(i): candExtra(i) = candExtra(j): candExtra(j) = te
        td = candDense(i): candDense(i) = candDense(j): candDense(j) = td
    Next i

    extCap = MaxDbl(cap, 1024)
    ReDim stoneExtras(0 To extCap - 1)
    k = UBound(sortedSizes) - LBound(sortedSizes) + 1

    ' Process from densest bucket (100%) down to sparsest (10%)
    For band = 12 To 1 Step -1
        For i = 0 To nCand - 1
            If Int(candDense(i) / 8#) = band Or (band = 1 And candDense(i) < 16#) Or (band = 12 And candDense(i) >= 96#) Then
                startIdx = IIf(candDense(i) >= 75#, 0, Int(NextRng() * k))
                For off = 0 To k - 1
                    sIdx = (startIdx + off) Mod k
                    radius = DiameterForBasis(sortedSizes(sIdx), settings.GapBasis) * 0.5
                    If IsValidInComponent(candX(i), candY(i), radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                        If Not OverlapsSpatialWithMeta(candX(i), candY(i), radius, candExtra(i), stoneExtras, settings.GapMm, settings.GapBasis, stones, idx) Then
                            If stoneCount >= extCap Then
                                extCap = extCap * 2
                                ReDim Preserve stoneExtras(0 To extCap - 1)
                            End If
                            stoneExtras(stoneCount) = candExtra(i)
                            AppendStone stones, stoneCount, cap, idx, candX(i), candY(i), sortedSizes(sIdx), origIndices(sIdx)
                            Exit For
                        End If
                    End If
                Next off
            End If
        Next i
    Next band
End Sub

Private Sub RunSizeGradient(ByRef comp As ShapeComponent, ByRef sortedSizes() As StoneSizeSpec, ByRef origIndices() As Long, ByRef settings As LayoutSettings, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double)
    Dim stepMm As Double, jitter As Double
    Dim nx As Long, ny As Long, ix As Long, iy As Long, nCand As Long, k As Long, i As Long, j As Long
    Dim candX() As Double, candY() As Double, candPref() As Long, candT() As Double
    Dim tx As Double, ty As Double, tt As Double, tp As Long
    Dim band As Long, u As Double, radius As Double, sIdx As Long, minAllowed As Long

    k = UBound(sortedSizes) - LBound(sortedSizes) + 1
    stepMm = MaxDbl(0.55, settings.StepMm * 0.6)
    jitter = stepMm * 0.35

    nx = Int((maxX - minX) / stepMm) + 1
    ny = Int((maxY - minY) / stepMm) + 1
    Do While CDbl(nx) * CDbl(ny) > 30000#
        stepMm = stepMm * 1.25
        nx = Int((maxX - minX) / stepMm) + 1
        ny = Int((maxY - minY) / stepMm) + 1
    Loop
    nCand = nx * ny
    ReDim candX(0 To nCand - 1): ReDim candY(0 To nCand - 1)
    ReDim candPref(0 To nCand - 1): ReDim candT(0 To nCand - 1)
    SeedRng settings.Seed + 23

    i = 0
    For iy = 0 To ny - 1
        For ix = 0 To nx - 1
            candX(i) = minX + ix * stepMm + (NextRng() - 0.5) * 2# * jitter
            candY(i) = minY + iy * stepMm + (NextRng() - 0.5) * 2# * jitter
            candT(i) = ProgressAtPoint(candX(i), candY(i), minX, maxX, minY, maxY, settings.GradientDirection)
            u = ClampDbl(candT(i) * CDbl(k - 1) + (NextRng() - 0.5) * 0.55, 0#, CDbl(k - 1))
            candPref(i) = CLng(u)
            i = i + 1
        Next ix
    Next iy

    For i = nCand - 1 To 1 Step -1
        j = Int(NextRng() * (i + 1))
        tx = candX(i): candX(i) = candX(j): candX(j) = tx
        ty = candY(i): candY(i) = candY(j): candY(j) = ty
        tt = candT(i): candT(i) = candT(j): candT(j) = tt
        tp = candPref(i): candPref(i) = candPref(j): candPref(j) = tp
    Next i

    For band = 0 To k - 1
        radius = DiameterForBasis(sortedSizes(band), settings.GapBasis) * 0.5
        For i = 0 To nCand - 1
            If candPref(i) = band Then
                If IsValidInComponent(candX(i), candY(i), radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                    If Not OverlapsSpatial(candX(i), candY(i), radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                        AppendStone stones, stoneCount, cap, idx, candX(i), candY(i), sortedSizes(band), origIndices(band)
                    End If
                End If
            End If
        Next i
    Next band

    ' Pocket fill restricted to sizes >= local gradient position
    For i = 0 To nCand - 1
        If k = 1 Then minAllowed = 0 Else minAllowed = Int(ClampDbl(candT(i) * (CDbl(k) - 0.15), 0#, CDbl(k - 1)))
        For sIdx = minAllowed To k - 1
            radius = DiameterForBasis(sortedSizes(sIdx), settings.GapBasis) * 0.5
            If IsValidInComponent(candX(i), candY(i), radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                If Not OverlapsSpatial(candX(i), candY(i), radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                    AppendStone stones, stoneCount, cap, idx, candX(i), candY(i), sortedSizes(sIdx), origIndices(sIdx)
                    Exit For
                End If
            End If
        Next sIdx
    Next i
End Sub

Private Sub RunCenterPattern(ByRef comp As ShapeComponent, ByRef singleSpec As StoneSizeSpec, ByVal singleOrig As Long, ByRef sortedSizes() As StoneSizeSpec, ByRef origIndices() As Long, ByRef settings As LayoutSettings, ByVal avgDiam As Double, ByVal minDiam As Double, ByRef stones() As PlacedStone, ByRef stoneCount As Long, ByRef cap As Long, ByRef idx As SpatialIndex, ByVal minX As Double, ByVal maxX As Double, ByVal minY As Double, ByVal maxY As Double, ByRef warnText As String)
    Dim cx As Double, cy As Double, maxDist As Double, d As Double
    Dim i As Long, k As Long, n As Long, ringIdx As Long, maxRings As Long
    Dim diam As Double, radius As Double, arcPitch As Double, ringPitch As Double
    Dim r As Double, circ As Double, dTheta As Double, phase As Double, theta As Double
    Dim px As Double, py As Double
    Dim b As Double, stepArc As Double, guard As Long
    Dim baseRays As Long, totalRays As Long, pass As Long, rayIdx As Long, stepR As Double
    Dim startSize As Long, off As Long, sIdx As Long, u As Double, extra As Double, baseExtra As Double, maxRadialExtra As Double

    cx = minX + (maxX - minX) * (0.5 + ClampDbl(settings.CenterOffsetXPct, -50#, 50#) / 100#)
    cy = minY + (maxY - minY) * (0.5 + ClampDbl(settings.CenterOffsetYPct, -50#, 50#) / 100#)

    maxDist = 1#
    For i = 0 To comp.Outer.Count - 1
        d = Distance2D(cx, cy, comp.Outer.Pts(i).x, comp.Outer.Pts(i).y)
        If d > maxDist Then maxDist = d
    Next i

    diam = DiameterForBasis(singleSpec, settings.GapBasis)
    radius = diam * 0.5
    arcPitch = diam + settings.GapMm
    ringPitch = diam + MaxDbl(settings.GapMm, settings.RingGapMm)

    If settings.LayoutMode = "circular" Then
        If IsValidInComponent(cx, cy, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
            If Not OverlapsSpatial(cx, cy, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                AppendStone stones, stoneCount, cap, idx, cx, cy, singleSpec, singleOrig
            End If
        End If
        maxRings = Int(maxDist / ringPitch) + 1
        If maxRings > 2000 Then maxRings = 2000
        For ringIdx = 1 To maxRings
            r = CDbl(ringIdx) * ringPitch
            circ = 2# * PI_VAL * r
            n = Int((circ + 1E-9) / arcPitch)
            If n >= 1 Then
                dTheta = (2# * PI_VAL) / CDbl(n)
                phase = CDbl(ringIdx Mod 2) * (dTheta * 0.5)
                For i = 0 To n - 1
                    theta = phase + CDbl(i) * dTheta
                    px = cx + r * Cos(theta): py = cy + r * Sin(theta)
                    If IsValidInComponent(px, py, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                        If Not OverlapsSpatial(px, py, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                            AppendStone stones, stoneCount, cap, idx, px, py, singleSpec, singleOrig
                        End If
                    End If
                Next i
            End If
        Next ringIdx

    ElseIf settings.LayoutMode = "spiral" Then
        If IsValidInComponent(cx, cy, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
            If Not OverlapsSpatial(cx, cy, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                AppendStone stones, stoneCount, cap, idx, cx, cy, singleSpec, singleOrig
            End If
        End If
        b = ringPitch / (2# * PI_VAL)
        stepArc = MinDbl(0.25, arcPitch / 8#)
        theta = arcPitch / MaxDbl(b, 0.001)
        guard = 0
        Do While guard < 250000
            guard = guard + 1
            r = b * theta
            If r > maxDist + ringPitch Then Exit Do
            px = cx + r * Cos(theta): py = cy + r * Sin(theta)
            If IsValidInComponent(px, py, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                If Not OverlapsSpatial(px, py, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                    AppendStone stones, stoneCount, cap, idx, px, py, singleSpec, singleOrig
                End If
            End If
            theta = theta + stepArc / MaxDbl(Sqr(r * r + b * b), 0.25)
        Loop

    Else ' radial-outward
        SeedRng settings.Seed + 7
        k = UBound(sortedSizes) - LBound(sortedSizes) + 1
        baseExtra = ((100# - ClampDbl(settings.DensityPct, 10#, 100#)) / 90#) * MaxDbl(2.4, avgDiam * 1.6)
        maxRadialExtra = MaxDbl(2.5, avgDiam * 1.6)

        radius = DiameterForBasis(sortedSizes(0), settings.GapBasis) * 0.5
        If IsValidInComponent(cx, cy, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
            If Not OverlapsSpatial(cx, cy, radius, settings.GapMm, settings.GapBasis, stones, idx) Then
                AppendStone stones, stoneCount, cap, idx, cx, cy, sortedSizes(0), origIndices(0)
            End If
        End If

        baseRays = Int(10 + (ClampDbl(settings.DensityPct, 10#, 100#) / 100#) * 18)
        If baseRays < 8 Then baseRays = 8
        totalRays = baseRays * 2
        stepR = MaxDbl(0.35, minDiam * 0.25)

        For pass = 0 To 1
            For rayIdx = pass To totalRays - 1 Step 2
                theta = (CDbl(rayIdx) * 2# * PI_VAL) / CDbl(totalRays)
                r = minDiam + settings.GapMm
                Do While r <= maxDist
                    u = ClampDbl(r / maxDist, 0#, 1#)
                    If settings.RadialDirection = "center-dense" Then
                        extra = baseExtra + u * maxRadialExtra
                    ElseIf settings.RadialDirection = "edge-dense" Then
                        extra = baseExtra + (1# - u) * maxRadialExtra
                    Else
                        extra = baseExtra
                    End If
                    px = cx + r * Cos(theta): py = cy + r * Sin(theta)
                    If k = 1 Then
                        startSize = 0
                    ElseIf settings.RadialDirection = "center-dense" Then
                        startSize = Int(ClampDbl(u * CDbl(k), 0#, CDbl(k - 1)))
                    Else
                        startSize = Int(NextRng() * k)
                    End If
                    For off = 0 To k - 1
                        sIdx = (startSize + off) Mod k
                        radius = DiameterForBasis(sortedSizes(sIdx), settings.GapBasis) * 0.5
                        If IsValidInComponent(px, py, radius, settings.EdgeGapMm, comp, minX, maxX, minY, maxY) Then
                            If Not OverlapsSpatial(px, py, radius, settings.GapMm, settings.GapBasis, stones, idx, extra) Then
                                AppendStone stones, stoneCount, cap, idx, px, py, sortedSizes(sIdx), origIndices(sIdx)
                                Exit For
                            End If
                        End If
                    Next off
                    r = r + stepR
                Loop
            Next rayIdx
        Next pass
    End If

    If Not PointInComponent(cx, cy, comp) And stoneCount < 12 Then
        warnText = Tr("Se{c}ilen merkez noktas{i} {s}ekil d{i}{s}{i}nda veya i{c} bo{s}lukta kald{i}; merkez kayd{i}rmay{i} deneyin.")
    End If
End Sub

Private Sub EvaluateReport(ByRef geom As ExtractedGeometry, ByRef stones() As PlacedStone, ByVal stoneCount As Long, ByRef settings As LayoutSettings, ByRef report As LayoutReport)
    Dim i As Long, j As Long, c As Long
    Dim dist As Double, clrStone As Double, clrHole As Double
    Dim maxInsideDist As Double, compDist As Double, maxDiam As Double
    Dim minX As Double, maxX As Double, minY As Double, maxY As Double
    Dim chkIdx As SpatialIndex
    Dim cx As Long, cy As Long, dx As Long, dy As Long, nx As Long, ny As Long, node As Long

    For i = 0 To stoneCount - 1
        If stones(i).SizeIndex >= LBound(report.CountsBySize) And stones(i).SizeIndex <= UBound(report.CountsBySize) Then
            report.CountsBySize(stones(i).SizeIndex) = report.CountsBySize(stones(i).SizeIndex) + 1
        End If
    Next i

    If stoneCount >= 2 Then
        minX = 1E+30: maxX = -1E+30: minY = 1E+30: maxY = -1E+30: maxDiam = 0#
        For i = 0 To stoneCount - 1
            If stones(i).x < minX Then minX = stones(i).x
            If stones(i).x > maxX Then maxX = stones(i).x
            If stones(i).y < minY Then minY = stones(i).y
            If stones(i).y > maxY Then maxY = stones(i).y
            If stones(i).StoneDiameter > maxDiam Then maxDiam = stones(i).StoneDiameter
            If stones(i).HoleDiameter > maxDiam Then maxDiam = stones(i).HoleDiameter
        Next i
        InitSpatialIndex chkIdx, minX, maxX, minY, maxY, maxDiam + settings.GapMm + 0.5, stoneCount
        For i = 0 To stoneCount - 1
            cx = Int((stones(i).x - chkIdx.MinX) / chkIdx.CellSize)
            cy = Int((stones(i).y - chkIdx.MinY) / chkIdx.CellSize)
            For dy = -1 To 1
                ny = cy + dy
                If ny >= 0 And ny < chkIdx.Rows Then
                    For dx = -1 To 1
                        nx = cx + dx
                        If nx >= 0 And nx < chkIdx.Cols Then
                            node = chkIdx.Heads(ny * chkIdx.Cols + nx)
                            Do While node >= 0
                                dist = Distance2D(stones(i).x, stones(i).y, stones(node).x, stones(node).y)
                                clrStone = dist - (stones(i).StoneDiameter + stones(node).StoneDiameter) * 0.5
                                clrHole = dist - (stones(i).HoleDiameter + stones(node).HoleDiameter) * 0.5
                                If clrStone + 1E-8 < settings.GapMm Then report.StoneViolations = report.StoneViolations + 1
                                If clrHole + 1E-8 < settings.GapMm Then report.HoleViolations = report.HoleViolations + 1
                                node = chkIdx.NextIdx(node)
                            Loop
                        End If
                    Next dx
                End If
            Next dy
            SpatialIndexAdd chkIdx, i, stones(i).x, stones(i).y
        Next i
    End If

    If report.HasBoundaryCheck Then
        For i = 0 To stoneCount - 1
            maxInsideDist = -1E+30
            For c = 0 To geom.ComponentCount - 1
                If PointInComponent(stones(i).x, stones(i).y, geom.Components(c)) Then
                    compDist = MinBoundaryDistanceComponent(stones(i).x, stones(i).y, geom.Components(c))
                    If compDist > maxInsideDist Then maxInsideDist = compDist
                End If
            Next c
            If maxInsideDist + 1E-8 < stones(i).StoneDiameter * 0.5 + settings.EdgeGapMm Then
                report.StoneBoundaryViolations = report.StoneBoundaryViolations + 1
            End If
            If maxInsideDist + 1E-8 < stones(i).HoleDiameter * 0.5 + settings.EdgeGapMm Then
                report.HoleBoundaryViolations = report.HoleBoundaryViolations + 1
            End If
        Next i
    End If
End Sub
