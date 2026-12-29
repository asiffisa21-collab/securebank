package securebank.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.time.ZoneId;

@Entity
@Table(name = "transactions")
public class Transaction {

    public static final ZoneId IST_ZONE = ZoneId.of("Asia/Kolkata");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String accountNumber;

    @Column(nullable = false)
    private String type; // DEPOSIT, WITHDRAW, TRANSFER_SENT, TRANSFER_RECEIVED

    @Column(nullable = false)
    private Double amount;

    @Column(nullable = true, length = 200)
    private String counterparty; // e.g., Receiver/Sender Name & Account Number

    @Column(nullable = true, length = 250)
    private String remark; // Optional user note

    @Column(nullable = false)
    private LocalDateTime timestamp = LocalDateTime.now(IST_ZONE);

    public Transaction() {}

    public Transaction(String accountNumber, String type, Double amount) {
        this(accountNumber, type, amount, null, null);
    }

    public Transaction(String accountNumber, String type, Double amount, String counterparty, String remark) {
        this.accountNumber = accountNumber;
        this.type = type;
        this.amount = amount;
        this.counterparty = counterparty;
        this.remark = (remark != null && !remark.trim().isEmpty()) ? remark.trim() : null;
        this.timestamp = LocalDateTime.now(IST_ZONE);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getAccountNumber() { return accountNumber; }
    public void setAccountNumber(String accountNumber) { this.accountNumber = accountNumber; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public String getCounterparty() { return counterparty; }
    public void setCounterparty(String counterparty) { this.counterparty = counterparty; }

    public String getRemark() { return remark; }
    public void setRemark(String remark) { this.remark = remark; }

    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }
}