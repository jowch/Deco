---
tags: talk
---
# Figures without the fiddling

Write the deck as text. Arrange the pictures by hand. Keep one file.

%% Notes live in Obsidian comments, so they never show in reading view. %%

## Pictures on one line share a height

![[field-a.png|200]] ![Field B](field-b.png) ![Field C](field-c.png)
Three different shapes, one row. Drop one on another to regroup them.

## Two lines make two rows

- Every row shares both edges
- Gaps stay equal
- The text takes the space that is left

{right 2/3}
![Field C](field-c.png) ![Field A](field-a.png)
![Field B](field-b.png) ![Ridge](ridge.png)

## Captions and references[^a]

![Control](field-a.png) ![Treated](field-b.png)
**A** Control cells | **B** Treated cells, imaged at the same exposure[^b]

- A caption moves with its picture
- References show up where they are cited

## Small print has a place of its own

![Field C](field-c.png)

Drag any text to the bottom edge to turn it into a footer. The rest of the slide makes room.

{footer}
Sources that you don't cite in the text go here.

## A crop is a trim, and it is undoable

{right 1/3 bleed}
{crop top 8 bottom 6}
![Lighthouse](figures/light%20house.png)

Double-click the picture to change the trim. The original stays whole, here and in PowerPoint.

## These are all the tags

| You write | It means |
| --- | --- |
| nothing | The layout decides |
| `{right 1/3}` | Also left, top, bottom, corners |
| `{right 1/3 bleed}` | Run out to the slide edge |
| `{full}` | The picture is the background |
| `{62,52 24x36}` | On top at that spot, in percent |
| `{crop top 20}` | Trim the picture on the next line |
| `{box 10,20 8x6}` | A white box, on top |
| `{footer}` | Small print along the bottom |
| `{dark}` | Dark slide |

## Compose a figure from pieces

```figure
a b
c b

[a] paper.png
    crop 3,9 44x37
    label Control
[c] paper.png
    crop 3,59 44x37
    label Treated
[b] group 4:3
    label Response
    field-b.png at 0,0 wide 100
        crop 3,3 90x90
    box 4,5 24x11 Day 3
    box 45,53 55x47
    paper.png at 47,56 wide 53
        crop 53,59 44x37
        box 3,5 34x22 Day 7
```

## Layer, cover and group

{5,18 52x65}
![A figure from a paper](paper.png)
{box 5,18 4.5x5}
{box 31,18 4.5x5}

{66,24 28x42}
{crop 52,9 46x39}
![Panel b on its own](paper.png)

{66,70 29x20}
The figure and the two boxes over its letters are one group, because no blank line separates them.

# The picture is the slide

{full}
![Ridge at dusk](ridge.png)

---

{dark}

> The file is the deck. Everything else is a view of it.

[^a]: Sample Author A, Sample Author B. An invented reference for this demo. *Journal of Examples*, 2024.
[^b]: Sample Author C. Another invented reference. *Example Letters*, 2025.
