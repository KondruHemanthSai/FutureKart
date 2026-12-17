from flask import Flask, request, jsonify
from flask_cors import CORS
import datetime
import os
import joblib
import pandas as pd

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "model", "inventory_forecast_pipeline.pkl")

if not os.path.exists(MODEL_PATH):
    raise FileNotFoundError(f"Model not found at {MODEL_PATH}")

model = joblib.load(MODEL_PATH)
feature_names = list(model.feature_names_in_)
print(f"ML inference microservice loaded ({len(feature_names)} features).")


def build_feature_row(category: str, lag_1: float, lag_2: float, lag_3: float) -> pd.DataFrame:
    normalized_category = category.lower().strip().replace(" ", "_")
    row = {col: 0 for col in feature_names}

    now = datetime.datetime.now()
    row["month"] = now.month
    row["weekofyear"] = now.isocalendar().week
    row["lag_1"] = float(lag_1)
    row["lag_2"] = float(lag_2)
    row["lag_3"] = float(lag_3)
    row["rolling_mean_3"] = (row["lag_1"] + row["lag_2"] + row["lag_3"]) / 3.0

    cat_col = f"cat_{normalized_category}"
    if cat_col in row:
        row[cat_col] = 1

    return pd.DataFrame([row])


@app.route("/", methods=["GET"])
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "healthy",
        "service": "ml-forecast-service",
        "model_loaded": True,
        "features": len(feature_names),
    }), 200


@app.route("/predict", methods=["POST"])
def predict():
    data = request.get_json() or {}
    category = data.get("category", "uncategorized")
    lags = data.get("lags", [0, 0, 0])
    df = build_feature_row(category, lags[0], lags[1], lags[2])
    predicted_sales = max(0.0, float(model.predict(df)[0]))
    return jsonify({"predicted_sales": round(predicted_sales, 2)}), 200


@app.route("/bulk_predict", methods=["POST"])
def bulk_predict():
    items = request.get_json()
    if not isinstance(items, list):
        return jsonify({"error": "Expected a list of prediction inputs"}), 400

    results = []
    for item in items:
        category = item.get("category", "uncategorized")
        lags = item.get("lags", [0, 0, 0])
        df = build_feature_row(category, lags[0], lags[1], lags[2])
        predicted_sales = max(0.0, float(model.predict(df)[0]))
        results.append({
            "product_id": item.get("product_id"),
            "predicted_sales": round(predicted_sales, 2),
        })
    return jsonify(results), 200


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5002))
    app.run(host="0.0.0.0", port=port, debug=False)
