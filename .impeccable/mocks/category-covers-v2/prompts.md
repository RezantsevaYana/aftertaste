# Предметные обложки: примерка v2

Три концепт-листа созданы встроенным imagegen, без CLI и без замены обложек
приложения. Каждый лист — 1536 × 1024, девять кадров в сетке 3 × 3.
Прототип показывает нужную область исходного листа средствами CSS.
Это концепты: выбор в прототипе не утверждает и не устанавливает серию.

Порядок кадров: книги, фильмы, сериалы; спектакли, музыка, выставки и музеи;
концерты, подкасты, лекции. В выбранном направлении можно будет отдельно
уточнить предмет и подготовить самостоятельные изображения категорий.

Файлы: `assets/drawn-v1.png`, `assets/print-v1.png`, `assets/photo-v1.png`.
Исходные генерации также сохранены в каталоге generated_images инструмента.

## Общая часть каждого промпта

Create one polished visual comparison contact sheet of category-cover concepts for the Russian cultural diary Aftertaste. The sheet must be a precise 3-by-3 grid: NINE equally sized landscape panels, all edge-to-edge, NO gutters, NO borders, NO outer margins. Overall sheet landscape 3:2, each panel landscape 3:2. No text, no letters, no numerals, no logos, no UI, no captions anywhere. Each panel is one independent clearly recognizable cultural still life, centered and large, about 75% of its panel, able to read at thumbnail size. Never let objects cross panel boundaries. A mature restrained art-book aesthetic. Physical objects, NOT abstract geometry, NOT pictograms, NOT cute cartoons. Palette: warm white paper, graphite and deep brown burgundy #4F1718, no olive or khaki. No recognizable commercial book/album covers, no branded equipment, no people.

## Рисунок — добавлено к общей части

STYLE: elegant contemporary editorial gouache and ink drawings, visible confident brushwork and quietly shaded three-dimensional objects, mostly warm-white grounds, deep wine accents, restrained paper texture, substantial objects rather than floating line icons. Objects in reading order: TOP LEFT an open hardcover book with visible page block and a burgundy cloth cover; TOP CENTER a metal film reel with a curled short film strip and visible sprocket holes, clearly NOT a vinyl record; TOP RIGHT an old compact CRT television with a blank screen and little antenna; MIDDLE LEFT two sculptural theatrical comedy and tragedy masks against a small fold of burgundy curtain; MIDDLE CENTER a black vinyl record halfway out of a plain ivory record sleeve with a wine label, ONLY this music panel has vinyl; MIDDLE RIGHT a framed still-life painting leaning next to one small sculptural ceramic vase, obvious gallery objects; BOTTOM LEFT a vintage handheld stage microphone on a narrow stand and its cable; BOTTOM CENTER a desktop broadcasting microphone with large over-ear headphones; BOTTOM RIGHT a vintage slide projector and a small projection screen, with a simple notebook at its foot. All nine look drawn by the same accomplished editorial illustrator.

## Гравюра — добавлено к общей части

STYLE: refined vintage wood engraving / fine linocut print for a contemporary cultural magazine, graphite-black engraved contours and controlled fine parallel hatching, small burgundy printed areas, no scratchy sketchy noise, no cartoon outlines, no modern flat vector icon look. The objects are realistic and very legible. Nine panels in reading order: TOP LEFT two stacked hardback books and an open book resting on top, a cloth bookmark; TOP CENTER a vintage cinema camera with two film magazines and a lens; TOP RIGHT an analog television with one small blank clapperboard leaning beside it, the television dominates; MIDDLE LEFT a theatre proscenium arch with a parted burgundy stage curtain and a tiny empty stage; MIDDLE CENTER the corner of a turntable and large vinyl record with a curved tonearm, vinyl ONLY here; MIDDLE RIGHT one classical anonymous sculptural bust on a plinth with an empty gilt frame behind, art-gallery feeling; BOTTOM LEFT a concert acoustic guitar on a simple stand beside a coiled microphone cable; BOTTOM CENTER a rounded studio microphone within its shock mount and one headphone earcup; BOTTOM RIGHT a lectern with a reading lamp, a few open pages and an unmarked projection screen behind, clearly a lecture setup. Consistent sophisticated printed line weight across all panels.

## Фото — добавлено к общей части

STYLE: photorealistic premium analog editorial product still-life photography, gentle daylight from one side, authentic tactile materials, quiet soft shadows, shallow but not blurry depth, large readable objects, subtle film grain, no glossy CGI, no dramatic black backgrounds. Each panel is shot on an ivory studio tabletop, with restrained deep-wine object details. Nine panels in reading order: TOP LEFT one burgundy linen-bound book lying open, realistic ivory pages with absolutely no visible writing; TOP CENTER a silver cinema film reel and a loose short length of perforated film; TOP RIGHT a handsome small cream vintage television with its blank dark screen and a simple remote in front; MIDDLE LEFT two matte ivory theatrical masks resting on burgundy velvet; MIDDLE CENTER a black vinyl record partly emerging from a completely plain burgundy paper sleeve, only this panel contains vinyl; MIDDLE RIGHT a framed small still-life painting leaning against an ivory wall next to a simple gallery plinth, no writing; BOTTOM LEFT a classic handheld dynamic stage microphone, a spotlight circle on the backdrop and a little cable, concert feeling; BOTTOM CENTER a substantial desktop podcast microphone and black over-ear headphones on a desk; BOTTOM RIGHT a wooden lecture lectern with an open blank notebook, pencil and a compact old projector nearby. All panels have the same editorial lighting, color grade and object scale.

## Просмотр

Из корня проекта:

```sh
python3 -m http.server 4174 --bind 127.0.0.1 --directory .impeccable/mocks
```

Адрес: http://127.0.0.1:4174/category-covers-v2/

Выбор сохраняется в localStorage этого прототипа под отдельным ключом.
Кнопка «Скачать выбор» выгружает JSON, не изменяя приложение.
