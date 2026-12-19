import React from "react";
import "./dashboard.css";

export function MetricRing({ value, series = [], total }) {
  let offset = 0;
  return (
    <span className="metricRing" aria-hidden="true">
      <svg viewBox="0 0 60 60">
        <circle className="ringTrack" cx="30" cy="30" r="25" />
        {total > 0 &&
          series.map(({ count, color }) => {
            const portion = Math.max(
              0,
              Math.min(100 - offset, (100 * count) / total),
            );
            const start = offset;
            offset += portion;
            return (
              portion > 0 && (
                <circle
                  key={color}
                  cx="30"
                  cy="30"
                  r="25"
                  pathLength="100"
                  fill="none"
                  stroke={color}
                  strokeWidth="5"
                  strokeDasharray={portion + " " + (100 - portion)}
                  strokeDashoffset={-start}
                  transform="rotate(-90 30 30)"
                />
              )
            );
          })}
      </svg>
      <strong>{value}</strong>
    </span>
  );
}

export default function DashboardBanner({
  section,
  title,
  description,
  tone = "mint",
  children,
}) {
  return (
    <section className="operationHero dashboardBanner" data-tone={tone}>
      <div>
        <p className="operationKicker">{section}</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {children}
    </section>
  );
}
