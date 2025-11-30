# Testing Instructions for Undo/Eraser Fixes

## How to Test Undo (One-by-One):
1. Open the application in your browser
2. Click to make 4 separate dots on the canvas
   - Dot 1, Dot 2, Dot 3, Dot 4
3. Click "↶ Undo" or press Ctrl+Z
   - **Expected**: Only Dot 4 disappears
4. Click "↶ Undo" again
   - **Expected**: Only Dot 3 disappears
5. Click "↶ Undo" again
   - **Expected**: Only Dot 2 disappears
6. Click "↷ Redo" or press Ctrl+Y
   - **Expected**: Dot 2 comes back
7. Click "↷ Redo" again
   - **Expected**: Dot 3 comes back

**Each stroke (including single dots) is now undone ONE BY ONE!**

## How to Test Eraser:
1. Draw something on the canvas
2. Click the "🧹 Eraser" button
   - **Expected**: Button turns red and shows "✏️ Draw"
3. Draw over part of your drawing
   - **Expected**: It erases (removes) what you draw over
4. Click the button again (now showing "✏️ Draw")
   - **Expected**: Button returns to yellow and shows "🧹 Eraser"
5. Draw normally
   - **Expected**: Drawing works normally again

## Keyboard Shortcuts:
- **Ctrl+Z**: Undo last stroke
- **Ctrl+Y** or **Ctrl+Shift+Z**: Redo
- **ESC**: Exit explore mode
- **Delete**: Remove selected drawing in forest

## What Was Fixed:

### Undo Issue:
- **Before**: Undo deleted the entire drawing
- **After**: Undo removes only the last stroke/action
- **How**: Canvas state is now saved BEFORE each stroke starts, not after

### Eraser Issue:
- **Before**: Eraser didn't work at all
- **After**: Eraser properly removes parts of the drawing
- **How**: 
  - Added `isErasing` flag to track eraser mode
  - Prevented `draw()` function from overriding `globalCompositeOperation`
  - Eraser uses 'destination-out' mode to remove pixels
