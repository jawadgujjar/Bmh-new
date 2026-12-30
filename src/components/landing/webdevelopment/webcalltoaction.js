"use client";

import React, { useState, useEffect } from "react";
import { DatePicker, ConfigProvider, theme } from "antd";
import styles from "../../../styles/landing/webdevelopment/webcalltoaction.module.css";
import Captcha, { RECAPTCHA_SITE_KEY } from "../../captcha/captcha";
import { formatInZone, zoneAbbr, zoneCity } from "@/lib/meetingTime";

// inModal: rendered inside a page CTA modal (z-index 10000), so the calendar
// popup must sit above that overlay instead of antd's default 1050.
function WebCalltoaction({ inModal = false }) {
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [message, setMessage] = useState("");
  const [dateTime, setDateTime] = useState(null); // dayjs value from antd DatePicker
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [messageType, setMessageType] = useState("");
  const [isClient, setIsClient] = useState(false);
  const [timeZone, setTimeZone] = useState("");

  useEffect(() => {
    setIsClient(true);
    // The picker works in the visitor's own local time
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
  }, []);

  const handleScheduleMeeting = async () => {
    setMessage("");
    setMessageType("");

    if (!name.trim() || !email.trim()) {
      setMessage("❌ Please enter your name and email");
      setMessageType("warning");
      return;
    }

    if (!dateTime) {
      setMessage("❌ Please select date & time");
      setMessageType("warning");
      return;
    }

    if (RECAPTCHA_SITE_KEY && !captchaToken) {
      setMessage("❌ Please complete the captcha");
      setMessageType("warning");
      return;
    }

    try {
      setLoading(true);

      const res = await fetch("/api/create-meet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          // ISO (UTC) so the server reads the exact moment the user picked
          dateTime: dateTime.toISOString(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          page: window.location.pathname,
          captchaToken,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create meeting");
      }

      const when = timeZone
        ? `${formatInZone(dateTime.toDate(), timeZone)} (${zoneAbbr(dateTime.toDate(), timeZone)})`
        : dateTime.format("MM/DD/YYYY h:mm A");
      setMessage(`
        ✅ Meeting scheduled successfully!
        • Your meeting: ${when}
        • A calendar invite with the Google Meet link was sent to ${email}
        • Admin has been notified
      `);
      setMessageType("success");
      setDateTime(null);

    } catch (err) {
      console.error("Error in handleScheduleMeeting:", err);
      setMessage(`❌ ${err.message}`);
      setMessageType("error");
    } finally {
      setLoading(false);
      // Captcha tokens are single-use
      setCaptchaReset((n) => n + 1);
    }
  };

  const getMessageClass = () => {
    switch(messageType) {
      case "success": return styles.successMessage;
      case "error": return styles.errorMessage;
      case "warning": return styles.warningMessage;
      default: return "";
    }
  };

  
  if (!isClient) {
    return (
      <div className={styles.container}>
        <div className={styles.contentWrapper}>
          <div className={styles.ctaSection}>
            <div style={{ 
              height: "40px", 
              backgroundColor: "rgba(255,255,255,0.1)", 
              width: "60%", 
              margin: "20px auto",
              borderRadius: "8px"
            }}></div>
            <div style={{ 
              height: "20px", 
              backgroundColor: "rgba(255,255,255,0.05)", 
              width: "80%", 
              margin: "10px auto",
              borderRadius: "4px"
            }}></div>
            <div style={{ 
              height: "150px", 
              backgroundColor: "rgba(255,255,255,0.05)", 
              width: "90%", 
              margin: "20px auto",
              borderRadius: "8px"
            }}></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      {/* Galaxy Stars Background */}
      <div className={styles.starsContainer}>
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className={`${styles.star} ${styles[`star${i}`]}`}></div>
        ))}
      </div>
      
      <div className={styles.contentWrapper}>
        {/* Process Section */}
        <div className={styles.process}>
          <h2 className={styles.processTitle}>How Our Process Works</h2>
          <div className={styles.steps}>
            <div className={styles.step}>
              <button className={styles.stepButton}>01 Consultation</button>
              <p className={styles.stepDescription}>
                Share your goals, and we'll analyze your needs to create a roadmap.
              </p>
            </div>
            <div className={styles.arrow}>&rarr;</div>
            <div className={styles.step}>
              <button className={styles.stepButton}>02 Strategy & Execution</button>
              <p className={styles.stepDescription}>
                We implement tailored solutions to maximize your business growth.
              </p>
            </div>
            <div className={styles.arrow}>&rarr;</div>
            <div className={styles.step}>
              <button className={styles.stepButton}>03 Results & Scaling</button>
              <p className={styles.stepDescription}>
                We ensure measurable success and help you scale efficiently.
              </p>
            </div>
          </div>
        </div>

        {/* Form Section */}
        <div className={styles.ctaSection} id="googleform">
          <h2 className={styles.ctaTitle}>Ready to Transform Your Business?</h2>
          <p className={styles.ctaSubtitle}>
            Whether you need digital solutions, marketing, or consulting, we deliver 
            results that drive growth. Let's discuss how we can help you succeed.
          </p>

          {/* Schedule Header */}
          <h3 style={{
            fontSize: "1.5rem",
            fontWeight: "600",
            color: "#f97316",
            marginBottom: "0.5rem"
          }}>
            Schedule a Free Google Meet
          </h3>
          
          <p style={{
            color: "#e2e8f0",
            marginBottom: "1.5rem",
            fontSize: "1rem"
          }}>
            Book a 30-minute consultation with our experts
          </p>

          {/* Name / Email */}
          <div className={styles.dateInputWrapper}>
            <label className={styles.dateLabel}>Your Name:</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setMessage("");
                setMessageType("");
              }}
              className={styles.dateInput}
            />
          </div>

          <div className={styles.dateInputWrapper}>
            <label className={styles.dateLabel}>Your Email:</label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setMessage("");
                setMessageType("");
              }}
              className={styles.dateInput}
            />
          </div>

          {/* Date/Time Picker */}
          <div className={styles.dateInputWrapper}>
            <label className={styles.dateLabel}>
              Select Date & Time:
            </label>
            <ConfigProvider
              theme={{
                algorithm: theme.darkAlgorithm,
                token: {
                  colorPrimary: "#f97316",
                  ...(inModal ? { zIndexPopupBase: 10100 } : {}),
                },
              }}
            >
              {/* Opens on a click anywhere in the field; OK button closes it */}
              <DatePicker
                showTime={{ use12Hours: true, format: "h:mm A", minuteStep: 5 }}
                format="MM/DD/YYYY h:mm A"
                needConfirm
                inputReadOnly
                placeholder="Select date & time"
                value={dateTime}
                onChange={(value) => {
                  setDateTime(value);
                  setMessage("");
                  setMessageType("");
                }}
                disabledDate={(current) => {
                  if (!current) return false;
                  const startOfToday = new Date();
                  startOfToday.setHours(0, 0, 0, 0);
                  // Past days and more than 90 days ahead (server rejects those too)
                  return current.valueOf() < startOfToday.getTime() ||
                    current.valueOf() > Date.now() + 90 * 24 * 60 * 60 * 1000;
                }}
                className={styles.dateInput}
                style={{ width: "100%" }}
              />
            </ConfigProvider>
            {timeZone && (
              <p style={{ margin: "6px 0 0", fontSize: "0.8rem", color: "#a0aec0" }}>
                Times are in your local time: {zoneCity(timeZone)} ({zoneAbbr(new Date(), timeZone)})
              </p>
            )}
          </div>

          <Captcha onToken={setCaptchaToken} resetSignal={captchaReset} />

          {/* Schedule Button */}
          <div style={{ marginTop: "1.5rem", textAlign: "center" }}>
            <button
              onClick={handleScheduleMeeting}
              disabled={loading}
              className={styles.getStartedButton}
            >
              {loading ? "Creating Meeting..." : "Get Started Now"}
            </button>
          </div>

          {/* Message Display */}
          {message && (
            <div className={`${styles.messageContainer} ${getMessageClass()}`}>
              <div style={{ 
                fontWeight: "600",
                marginBottom: "10px",
                display: "flex",
                alignItems: "center",
                gap: "10px"
              }}>
                {messageType === "success" ? "✅ Success!" : 
                 messageType === "warning" ? "⚠️ Notice" : "❌ Error"}
              </div>
              {message.split('\n').map((line, i) => (
                <div key={i} style={{ 
                  margin: i === 0 ? "0 0 8px 0" : "5px 0",
                  fontWeight: i === 0 ? "600" : "normal"
                }}>
                  {line.trim()}
                </div>
              ))}
            </div>
          )}

          {/* Instructions */}
          <div style={{
              marginTop: "1.5rem",
              padding: "1rem",
              backgroundColor: "rgba(255, 255, 255, 0.05)",
              borderRadius: "0.5rem",
              border: "1px solid rgba(255, 255, 255, 0.1)"
            }}>
              <h4 style={{
                color: "#f97316",
                marginBottom: "0.8rem",
                fontSize: "1rem"
              }}>
                📌 How it works:
              </h4>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: "1rem",
                textAlign: "left"
              }}>
                <div>
                  <div style={{
                    backgroundColor: "#f97316",
                    color: "white",
                    width: "25px",
                    height: "25px",
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: "8px",
                    fontWeight: "600",
                    fontSize: "0.8rem"
                  }}>1</div>
                  <span style={{ fontWeight: "500", fontSize: "0.9rem" }}>Your Details</span>
                  <p style={{ marginTop: "3px", color: "#a0aec0", fontSize: "0.8rem" }}>
                    Enter your name & email
                  </p>
                </div>
                
                <div>
                  <div style={{
                    backgroundColor: "#f97316",
                    color: "white",
                    width: "25px",
                    height: "25px",
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: "8px",
                    fontWeight: "600",
                    fontSize: "0.8rem"
                  }}>2</div>
                  <span style={{ fontWeight: "500", fontSize: "0.9rem" }}>Select Time</span>
                  <p style={{ marginTop: "3px", color: "#a0aec0", fontSize: "0.8rem" }}>
                    Choose your preferred slot
                  </p>
                </div>
                
                <div>
                  <div style={{
                    backgroundColor: "#f97316",
                    color: "white",
                    width: "25px",
                    height: "25px",
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: "8px",
                    fontWeight: "600",
                    fontSize: "0.8rem"
                  }}>3</div>
                  <span style={{ fontWeight: "500", fontSize: "0.9rem" }}>Schedule Meeting</span>
                  <p style={{ marginTop: "3px", color: "#a0aec0", fontSize: "0.8rem" }}>
                    We'll send you Google Meet details
                  </p>
                </div>
              </div>
            </div>

          {/* Features */}
          <div className={styles.features}>
            <div className={styles.feature}>
              <span>⏱️</span>
              <span>30-minute free consultation</span>
            </div>
            <div className={styles.feature}>
              <span>📅</span>
              <span>Flexible scheduling</span>
            </div>
            <div className={styles.feature}>
              <span>📧</span>
              <span>Instant confirmation</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WebCalltoaction;