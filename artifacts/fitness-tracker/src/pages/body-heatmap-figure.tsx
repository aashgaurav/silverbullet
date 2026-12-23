import {
  getBodyHeatmapChange,
  selectHeatmapModel,
  type BodyHeatmapChange,
  type HeatmapModel,
} from "./body-heatmap";

type MeasurementKey =
  | "chest"
  | "shoulders"
  | "leftBiceps"
  | "rightBiceps"
  | "leftTriceps"
  | "rightTriceps"
  | "leftForearm"
  | "rightForearm"
  | "leftThigh"
  | "rightThigh"
  | "leftCalf"
  | "rightCalf";

export type BodyHeatmapChanges = Record<MeasurementKey, BodyHeatmapChange>;
type ViewSide = "anterior" | "posterior";

const measurementLabels: Record<MeasurementKey, string> = {
  chest: "Chest circumference",
  shoulders: "Shoulder circumference",
  leftBiceps: "Left bicep circumference",
  rightBiceps: "Right bicep circumference",
  leftTriceps: "Left tricep circumference",
  rightTriceps: "Right tricep circumference",
  leftForearm: "Left forearm circumference",
  rightForearm: "Right forearm circumference",
  leftThigh: "Left thigh circumference",
  rightThigh: "Right thigh circumference",
  leftCalf: "Left calf circumference",
  rightCalf: "Right calf circumference",
};

function colorFor(changes: BodyHeatmapChanges, key: MeasurementKey): string {
  return changes[key].color;
}

function labelFor(changes: BodyHeatmapChanges, key: MeasurementKey, side: string): string {
  return `${side} ${measurementLabels[key].toLowerCase()}: ${changes[key].label}. Circumference is a proxy, not a direct measure of muscle mass.`;
}

function BodyView({
  model,
  view,
  changes,
}: {
  model: HeatmapModel;
  view: ViewSide;
  changes: BodyHeatmapChanges;
}) {
  const anterior = view === "anterior";
  const prefix = `${model}-${view}`;
  const outline = model === "male"
    ? "M82 48 C68 51 59 59 54 72 L36 97 L45 105 L64 88 L69 135 Q72 155 78 177 L72 195 L77 215 L71 259 L68 316 Q83 322 95 316 L108 219 L112 219 L125 316 Q137 322 152 316 L149 259 L143 215 L148 195 L142 177 Q148 155 151 135 L156 88 L175 105 L184 97 L166 72 C161 59 152 51 138 48 C128 42 92 42 82 48 Z"
    : "M87 49 C77 52 68 58 63 70 L43 97 L51 105 L70 87 L73 128 Q76 148 84 161 C89 170 88 179 79 187 L65 198 L72 207 L70 258 L68 316 Q83 322 96 316 L108 218 L112 218 L124 316 Q138 322 152 316 L150 258 L148 207 L155 198 L141 187 C132 179 131 170 136 161 Q144 148 147 128 L150 87 L169 105 L177 97 L157 70 C152 58 143 52 133 49 C125 44 95 44 87 49 Z";
  const torso = model === "male"
    ? "M82 48 C68 51 59 59 54 72 L67 122 Q73 144 78 177 L142 177 Q147 144 153 122 L166 72 C161 59 152 51 138 48 C128 42 92 42 82 48 Z"
    : "M87 49 C77 52 68 58 63 70 L72 111 Q77 135 87 151 C93 161 91 172 82 181 L65 198 Q110 216 155 198 L138 181 C129 172 127 161 133 151 Q143 135 148 111 L157 70 C152 58 143 52 133 49 C125 44 95 44 87 49 Z";
  const leftChest = model === "male"
    ? "M70 82 Q88 73 107 82 L107 111 Q88 117 75 105 Z"
    : "M71 83 Q87 72 106 82 L106 102 Q101 115 88 114 Q73 111 71 96 Z";
  const rightChest = model === "male"
    ? "M150 82 Q132 73 113 82 L113 111 Q132 117 145 105 Z"
    : "M149 83 Q133 72 114 82 L114 102 Q119 115 132 114 Q147 111 149 96 Z";
  const leftShoulder = model === "male"
    ? "M58 66 Q74 52 94 58 L105 72 Q87 80 67 84 Z"
    : "M63 66 Q77 54 94 59 L105 72 Q86 78 70 83 Z";
  const rightShoulder = model === "male"
    ? "M162 66 Q146 52 126 58 L115 72 Q133 80 153 84 Z"
    : "M157 66 Q143 54 126 59 L115 72 Q134 78 150 83 Z";
  const armLeft = model === "male" ? "M48 96 Q58 92 64 101 L73 130 L67 152 Q59 155 54 145 L43 112 Z" : "M51 96 Q60 93 65 102 L72 130 L67 151 Q59 154 55 144 L46 112 Z";
  const armRight = model === "male" ? "M172 96 Q162 92 156 101 L147 130 L153 152 Q161 155 166 145 L177 112 Z" : "M169 96 Q160 93 155 102 L148 130 L153 151 Q161 154 165 144 L174 112 Z";
  const forearmLeft = "M54 147 Q61 151 68 149 L72 177 L66 190 Q59 188 56 181 L49 158 Z";
  const forearmRight = "M166 147 Q159 151 152 149 L148 177 L154 190 Q161 188 164 181 L171 158 Z";
  const legLeft = model === "male"
    ? "M79 187 Q95 193 108 188 L104 238 L98 272 L96 315 Q83 321 70 315 L73 260 L75 218 Z"
    : "M81 177 Q96 185 108 180 L104 238 L98 272 L96 315 Q83 321 70 315 L73 260 L75 218 Z";
  const legRight = model === "male"
    ? "M141 187 Q125 193 112 188 L116 238 L122 272 L124 315 Q137 321 150 315 L147 260 L145 218 Z"
    : "M139 177 Q124 185 112 180 L116 238 L122 272 L124 315 Q137 321 150 315 L147 260 L145 218 Z";
  const hipWidth = model === "female" ? "M77 155 Q110 174 143 155 L148 191 Q110 205 72 191 Z" : "M78 158 Q110 170 142 158 L146 190 Q110 198 74 190 Z";

  const region = (key: MeasurementKey, d: string, side: string) => (
    <path
      key={`${key}-${side}`}
      d={d}
      fill={colorFor(changes, key)}
      stroke="#65747b"
      strokeWidth="1.4"
      strokeLinejoin="round"
      aria-label={labelFor(changes, key, side)}
    />
  );
  const label = (x: number, y: number, text: string) => (
    <text
      key={`${text}-${x}-${y}`}
      x={x}
      y={y}
      textAnchor="middle"
      fontSize="9"
      fontWeight="800"
      letterSpacing=".2"
      fill="#26343a"
      stroke="#f7faf9"
      strokeWidth="2.5"
      paintOrder="stroke"
      aria-hidden="true"
    >
      {text}
    </text>
  );

  return (
    <figure className="min-w-0" data-testid={`body-heatmap-${view}`}>
      <svg
        className="mx-auto block h-auto w-full max-w-[250px]"
        viewBox="0 0 220 345"
        role="img"
        aria-labelledby={`${prefix}-title ${prefix}-description`}
      >
        <title id={`${prefix}-title`}>{model === "male" ? "Male" : "Female"} {anterior ? "anterior" : "posterior"} circumference comparison</title>
        <desc id={`${prefix}-description`}>
          {anterior ? "Front" : "Back"} anatomical view. Colored muscle-associated regions represent relative circumference changes from the selected baseline. Waist, hips, and body fat are not mapped as muscle growth.
        </desc>
        <circle cx="110" cy="25" r="15" fill="#e8edef" stroke="#718087" strokeWidth="1.6" />
        <path d="M99 39 L121 39 L123 54 L97 54 Z" fill="#e8edef" stroke="#718087" strokeWidth="1.5" />
        <path d={outline} fill="#e8edef" stroke="#718087" strokeWidth="2" strokeLinejoin="round" />
        <path d={torso} fill="#f2f5f5" stroke="#718087" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={armLeft} fill="#f2f5f5" stroke="#718087" strokeWidth="1.4" strokeLinejoin="round" />
        <path d={armRight} fill="#f2f5f5" stroke="#718087" strokeWidth="1.4" strokeLinejoin="round" />
        <path d={forearmLeft} fill="#f2f5f5" stroke="#718087" strokeWidth="1.3" strokeLinejoin="round" />
        <path d={forearmRight} fill="#f2f5f5" stroke="#718087" strokeWidth="1.3" strokeLinejoin="round" />
        <path d={legLeft} fill="#f2f5f5" stroke="#718087" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={legRight} fill="#f2f5f5" stroke="#718087" strokeWidth="1.5" strokeLinejoin="round" />
        {model === "female" && <path d="M87 151 Q110 164 133 151 Q128 169 141 182 L155 198 Q110 216 65 198 L79 182 Q92 169 87 151 Z" fill="#e8edef" stroke="#89969a" strokeWidth="1.2" />}
        {anterior ? (
          <>
            {region("shoulders", leftShoulder, "Left")}
            {region("shoulders", rightShoulder, "Right")}
            {region("chest", leftChest, "Left")}
            {region("chest", rightChest, "Right")}
            {region("leftBiceps", "M48 99 Q56 96 62 103 L68 127 L61 145 Q55 144 52 135 L44 112 Z", "Left")}
            {region("rightBiceps", "M172 99 Q164 96 158 103 L152 127 L159 145 Q165 144 168 135 L176 112 Z", "Right")}
            {region("leftForearm", forearmLeft, "Left")}
            {region("rightForearm", forearmRight, "Right")}
            {region("leftThigh", legLeft, "Left")}
            {region("rightThigh", legRight, "Right")}
          </>
        ) : (
          <>
            {region("shoulders", leftShoulder, "Left posterior")}
            {region("shoulders", rightShoulder, "Right posterior")}
            <path d="M72 83 Q91 92 107 86 L107 147 Q90 151 77 139 Z" fill="#e1e7e8" stroke="#89969a" strokeWidth="1" />
            <path d="M148 83 Q129 92 113 86 L113 147 Q130 151 143 139 Z" fill="#e1e7e8" stroke="#89969a" strokeWidth="1" />
            <path d={hipWidth} fill="#e8edef" stroke="#89969a" strokeWidth="1" />
            {region("leftTriceps", "M48 100 Q56 96 63 103 L68 128 L61 146 Q55 145 52 135 L44 112 Z", "Left")}
            {region("rightTriceps", "M172 100 Q164 96 157 103 L152 128 L159 146 Q165 145 168 135 L176 112 Z", "Right")}
            {region("leftForearm", forearmLeft, "Left posterior")}
            {region("rightForearm", forearmRight, "Right posterior")}
            {region("leftThigh", legLeft, "Left")}
            {region("rightThigh", legRight, "Right")}
          </>
        )}
        {region("leftCalf", "M73 263 L98 268 L96 315 Q83 320 70 315 Z", "Left")}
        {region("rightCalf", "M147 263 L122 268 L124 315 Q137 320 150 315 Z", "Right")}
        <path d="M110 80 L110 174" fill="none" stroke="#9aa6aa" strokeWidth="1.1" strokeDasharray="2 3" aria-hidden="true" />
        {anterior ? (
          <>
            {label(78, 75, "DELTOID")}
            {label(142, 75, "DELTOID")}
            {label(88, 99, "CHEST")}
            {label(132, 99, "CHEST")}
            {label(55, 121, "BICEP")}
            {label(165, 121, "BICEP")}
            {label(60, 169, "FOREARM")}
            {label(160, 169, "FOREARM")}
            {label(88, 231, "THIGH")}
            {label(132, 231, "THIGH")}
            {label(84, 292, "CALF")}
            {label(136, 292, "CALF")}
          </>
        ) : (
          <>
            {label(78, 75, "DELTOID")}
            {label(142, 75, "DELTOID")}
            {label(88, 115, "BACK")}
            {label(132, 115, "BACK")}
            {label(55, 122, "TRICEP")}
            {label(165, 122, "TRICEP")}
            {label(88, 231, "THIGH")}
            {label(132, 231, "THIGH")}
            {label(84, 292, "CALF")}
            {label(136, 292, "CALF")}
          </>
        )}
      </svg>
      <figcaption className="mt-1 text-center text-xs font-bold uppercase tracking-[.16em] text-muted-foreground">
        {anterior ? "Anterior · front" : "Posterior · back"}
      </figcaption>
    </figure>
  );
}

export default function BodyHeatmapFigure({
  biologicalSex,
  changes,
}: {
  biologicalSex?: string | null;
  changes: BodyHeatmapChanges;
}) {
  const model = selectHeatmapModel(biologicalSex);
  return (
    <div className="w-full" role="group" aria-label={`${model} body circumference comparison map`}>
      <div className="grid grid-cols-2 items-start gap-1 sm:gap-4">
        <BodyView model={model} view="anterior" changes={changes} />
        <BodyView model={model} view="posterior" changes={changes} />
      </div>
      <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
        {model === "male" ? "Male" : "Female"} anatomical model. Circumference changes are proxies and do not directly measure muscle mass.
      </p>
      <ul className="sr-only" aria-label="Mapped circumference changes">
        {(Object.keys(measurementLabels) as MeasurementKey[]).map((key) => (
          <li key={key}>{measurementLabels[key]}: {changes[key].label}</li>
        ))}
      </ul>
    </div>
  );
}

export function makeBodyHeatmapChanges(
  earlier: object | undefined,
  latest: object | undefined,
): BodyHeatmapChanges {
  const keys: MeasurementKey[] = [
    "chest",
    "shoulders",
    "leftBiceps",
    "rightBiceps",
    "leftTriceps",
    "rightTriceps",
    "leftForearm",
    "rightForearm",
    "leftThigh",
    "rightThigh",
    "leftCalf",
    "rightCalf",
  ];
  return Object.fromEntries(keys.map((key) => [
    key,
    getBodyHeatmapChange(
      earlier ? Reflect.get(earlier, key) : undefined,
      latest ? Reflect.get(latest, key) : undefined,
    ),
  ])) as BodyHeatmapChanges;
}
