import React from "react";
import "./FallingBlossoms.css"; 

export default function FallingBlossoms({ ambient = false }) {
  // Render 15 cánh hoa, CSS sẽ xử lý vị trí và animation
  return (
    <div className={`falling-blossoms-container ${ambient ? "ambient-blossoms-container" : ""}`} aria-hidden="true">
      {Array.from({ length: ambient ? 8 : 15 }).map((_, index) => (
        <div key={index} className="blossom"></div>
      ))}
    </div>
  );
}