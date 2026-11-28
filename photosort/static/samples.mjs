function polygon(context, points, color) {
  context.fillStyle = color;
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  context.fill();
}

function gradient(context, stops, y) {
  const shade = context.createLinearGradient(0, 0, 480, y);
  stops.forEach(([offset, color]) => shade.addColorStop(offset, color));
  context.fillStyle = shade;
  context.fillRect(0, 0, 480, 320);
}

function landscape(power, light) {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 320;
  const context = canvas.getContext("2d");
  if (power === "trail") {
    gradient(context, [[0, "#6ba7a9"], [.48, "#e0b372"], [1, "#f3e1ac"]], 30);
    polygon(context, [[0, 168], [121, 75], [219, 176], [302, 102], [480, 164], [480, 320], [0, 320]], "#436a59");
    polygon(context, [[0, 201], [126, 153], [218, 183], [361, 155], [480, 199], [480, 320], [0, 320]], "#739459");
    polygon(context, [[193, 320], [232, 242], [314, 191], [303, 233], [277, 276], [283, 320]], "#dfbc82");
  } else if (power === "water") {
    gradient(context, [[0, "#f1cc9f"], [.45, "#9d8799"], [1, "#415879"]], 26);
    polygon(context, [[0, 191], [59, 120], [102, 156], [224, 74], [332, 156], [480, 136], [480, 320], [0, 320]], "#303d65");
    polygon(context, [[0, 199], [134, 178], [305, 209], [480, 168], [480, 320], [0, 320]], "#428493");
    for (let index = 0; index < 16; index++) {
      context.fillStyle = index % 3 === 0 ? "#d1dcb6" : "#5a99a2";
      context.fillRect(80 + (index * 37 % 310), 216 + index * 6, 19 + (index * 13 % 48), 2);
    }
  } else {
    gradient(context, [[0, "#ffdda8"], [.48, "#ed985d"], [1, "#bb5355"]], 79);
    polygon(context, [[47, 320], [49, 133], [181, 62], [240, 120], [240, 320]], "#864f51");
    polygon(context, [[234, 320], [234, 134], [351, 150], [390, 75], [480, 117], [480, 320]], "#46445a");
    for (let col = 0; col < 6; col++) {
      for (let row = 0; row < 4; row++) {
        context.fillStyle = (row + col) % 3 === 0 ? "#f9cb85" : "#393551";
        context.fillRect(96 + col * 47, 157 + row * 34, 12, 17);
      }
    }
  }
  if (light) {
    context.fillStyle = "rgba(255,245,211,.12)";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

function jpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Sample encoding did not finish.")), "image/jpeg", quality);
  });
}

export async function makeSamples() {
  const [trail, trailEdit, water, waterEdit, city] = await Promise.all([
    jpeg(landscape("trail"), .93),
    jpeg(landscape("trail", true), .74),
    jpeg(landscape("water"), .91),
    jpeg(landscape("water", true), .77),
    jpeg(landscape("city"), .88),
  ]);
  const file = (blob, name) => new File([blob], name, {type: "image/jpeg"});
  return [
    file(trail, "trail-original.jpg"),
    file(trail, "trail-shared.jpg"),
    file(trailEdit, "trail-warm-edit.jpg"),
    file(water, "lake-original.jpg"),
    file(water, "lake-backup.jpg"),
    file(waterEdit, "lake-warm-edit.jpg"),
    file(city, "evening-street.jpg"),
  ];
}
