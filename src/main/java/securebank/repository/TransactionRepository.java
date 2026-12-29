package securebank.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import securebank.model.Transaction;
import java.time.LocalDateTime;
import java.util.List;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {
    List<Transaction> findByAccountNumberOrderByTimestampDesc(String accountNumber);

    List<Transaction> findByAccountNumberAndTypeAndTimestampBetween(
            String accountNumber,
            String type,
            LocalDateTime start,
            LocalDateTime end
    );
}