package securebank.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.time.ZoneId;

@Entity
@Table(name = "deposit_requests")
public class DepositRequest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long userId;

    @Column(nullable = false)
    private String userName;

    @Column(nullable = false)
    private String accountNumber;

    @Column(nullable = false)
    private Double amount;

    // DEPOSIT, WITHDRAW, TRANSFER (nullable = true for backward compatibility)
    @Column(nullable = true)
    private String requestType = "DEPOSIT";

    // Used only for TRANSFER approval requests (Senior Citizen > Rs. 25,000)
    @Column(nullable = true)
    private String toAccountNumber;

    @Column(nullable = true, length = 200)
    private String remark;

    @Column(nullable = false)
    private String status = "PENDING"; // PENDING, APPROVED, REJECTED

    @Column(nullable = false)
    private LocalDateTime requestedAt = LocalDateTime.now(IST);

    @Column(nullable = true)
    private LocalDateTime processedAt;

    public DepositRequest() {}

    public DepositRequest(Long userId, String userName, String accountNumber, Double amount,
                          String requestType, String toAccountNumber, String remark) {
        this.userId = userId;
        this.userName = userName;
        this.accountNumber = accountNumber;
        this.amount = amount;
        this.requestType = (requestType != null && !requestType.isEmpty()) ? requestType : "DEPOSIT";
        this.toAccountNumber = toAccountNumber;
        this.remark = (remark != null && !remark.trim().isEmpty()) ? remark.trim() : null;
        this.status = "PENDING";
        this.requestedAt = LocalDateTime.now(IST);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getUserName() { return userName; }
    public void setUserName(String userName) { this.userName = userName; }

    public String getAccountNumber() { return accountNumber; }
    public void setAccountNumber(String accountNumber) { this.accountNumber = accountNumber; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public String getRequestType() {
        return (requestType != null && !requestType.isEmpty()) ? requestType : "DEPOSIT";
    }
    public void setRequestType(String requestType) { this.requestType = requestType; }

    public String getToAccountNumber() { return toAccountNumber; }
    public void setToAccountNumber(String toAccountNumber) { this.toAccountNumber = toAccountNumber; }

    public String getRemark() { return remark; }
    public void setRemark(String remark) { this.remark = remark; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getRequestedAt() { return requestedAt; }
    public void setRequestedAt(LocalDateTime requestedAt) { this.requestedAt = requestedAt; }

    public LocalDateTime getProcessedAt() { return processedAt; }
    public void setProcessedAt(LocalDateTime processedAt) { this.processedAt = processedAt; }
}