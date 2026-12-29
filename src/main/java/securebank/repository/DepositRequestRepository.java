package securebank.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import securebank.model.DepositRequest;
import java.util.List;

public interface DepositRequestRepository extends JpaRepository<DepositRequest, Long> {
    List<DepositRequest> findByUserIdOrderByRequestedAtDesc(Long userId);
    List<DepositRequest> findByStatusOrderByRequestedAtDesc(String status);
}